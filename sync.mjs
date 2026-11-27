import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

export const SOURCE = 'https://clusterhosting.cloud/api/vps-feed'
const ROOT = dirname(fileURLToPath(import.meta.url))
const STATES = new Set(['available','backorder','soldout','configure','check','unknown'])
const textFields = ['id','name','family','product_type','virtualization','country_code','city','datacenter','cpu_model','ram_type','storage_type','uplink','ipv6_prefix','currency','price_scope','product_url','order_url']
const numericFields = ['vcpu','ram_gb','storage_gb','traffic_tb_per_30_days','ipv4_count','price','billing_days']
const assert = (condition,message) => { if (!condition) throw new Error(message) }

export function normalize(feed, now = new Date()) {
  assert(feed?.schema_version === 1 && feed.provider === 'ClusterHosting' && feed.website === 'https://clusterhosting.cloud','Unsupported catalogue')
  assert(Array.isArray(feed.plans) && feed.plans.length > 0,'Empty catalogue')
  const generated = Date.parse(feed.generated_at)
  assert(Number.isFinite(generated) && generated <= +now + 5000 && +now-generated <= 300000,'Invalid or stale feed generation timestamp')
  const checked = Date.parse(feed.stock_checked_at)
  const fresh = feed.stock_response_valid === true && Number.isFinite(checked) && checked <= generated && generated-checked <= 125000 && +now-checked <= 300000
  const seen = new Set()
  const plans = feed.plans.map(p => {
    const row = {provider:'ClusterHosting'}
    for (const key of textFields) {
      assert(typeof p[key] === 'string' && p[key].length > 0 && p[key].length <= 250 && !/[\r\n\x00-\x1f]/.test(p[key]),'Invalid '+key)
      row[key] = p[key]
    }
    for (const key of numericFields) {
      assert(typeof p[key] === 'number' && Number.isFinite(p[key]) && p[key] > 0 && (key === 'price' || Number.isInteger(p[key])),'Invalid '+key)
      row[key] = p[key]
    }
    assert(/^[a-z0-9-]+$/.test(row.id) && !seen.has(row.id),'Invalid/duplicate product ID')
    seen.add(row.id)
    assert(row.currency==='EUR' && row.billing_days===30 && row.price_scope==='base_vps' && row.product_type==='VPS','Unexpected billing or product type')
    assert(/^https:\/\/clusterhosting\.cloud\/(core|ryzen|xeon)-vps\/[a-z0-9-]+\/$/.test(row.product_url),'Invalid product URL')
    assert(/^https:\/\/panel\.clusterhosting\.cloud\/order\/[0-9a-f-]{36}$/.test(row.order_url),'Invalid order URL')
    const state = fresh && STATES.has(p.availability) && p.stock_checked_at === feed.stock_checked_at ? p.availability : 'unknown'
    return {...row,availability:state,in_stock:state==='available'?true:['backorder','soldout'].includes(state)?false:null,stock_checked_at:fresh?new Date(checked).toISOString():null}
  }).sort((a,b)=>a.price-b.price||a.id.localeCompare(b.id))
  return {schema_version:1,provider:'ClusterHosting',source:SOURCE,observed_at:new Date(generated).toISOString(),stock_checked_at:fresh?new Date(checked).toISOString():null,stock_response_valid:fresh,plans}
}

export function toCsv(rows) {
  const keys=Object.keys(rows[0])
  const quote=v=>'"'+String(v??'').replaceAll('"','""')+'"'
  return [keys.map(quote).join(','),...rows.map(r=>keys.map(k=>quote(r[k])).join(','))].join('\r\n')+'\r\n'
}
const md = value => String(value).replaceAll('|','\\|').replace(/[<>]/g,'').replace(/\r?\n/g,' ')
export function renderReport(snapshot) {
  const p=snapshot.plans
  const cheapest=p[0]
  const available=p.filter(r=>r.availability==='available')
  const ram=[...p].sort((a,b)=>b.ram_gb/b.price-a.ram_gb/a.price||a.price-b.price)[0]
  const storage=[...p].sort((a,b)=>b.storage_gb/b.price-a.storage_gb/a.price||a.price-b.price)[0]
  const under5=p.filter(r=>r.price<5)
  const fmt=n=>'€'+n.toFixed(2)
  const lines=[
    '# ClusterHosting VPS pricing snapshot',
    '',
    'Provider-published data, not an independent market comparison.',
    '',
    'Catalogue observed: '+snapshot.observed_at+' (UTC). Stock is a point-in-time observation, not a reservation or guarantee.',
    'Stock checked: '+(snapshot.stock_checked_at??'Unknown')+'. For current availability, use the [live feed]('+SOURCE+').',
    '',
    'Prices are base VPS prices in EUR per prepaid 30-day period. Confirm final costs and terms at checkout.',
    '',
    '## Summary of standard ClusterHosting plans',
    '',
    '- Lowest listed base price: '+md(cheapest.name)+' ('+fmt(cheapest.price)+').',
    '- Lowest price observed in stock: '+(available.length?md(available[0].name)+' ('+fmt(available[0].price)+')':'No confirmed available plan in this snapshot')+'.',
    '- Plans below €5: '+(under5.map(r=>md(r.name)+' ('+fmt(r.price)+')').join(', ')||'None')+'.',
    '- Highest advertised RAM per euro: '+md(ram.name)+' ('+(ram.ram_gb/ram.price).toFixed(2)+' GB/EUR).',
    '- Highest advertised NVMe storage per euro: '+md(storage.name)+' ('+(storage.storage_gb/storage.price).toFixed(2)+' GB/EUR).',
    '',
    'Ratios compare advertised resource allocations only; they do not measure performance.',
    '',
    '| Plan | CPU model | vCPU | RAM (GB) | NVMe (GB) | Traffic (TB/30 days) | EUR/30 days | Observed stock |',
    '|---|---|---:|---:|---:|---:|---:|---|',
    ...p.map(r=>'| ['+md(r.name)+']('+r.product_url+') | '+md(r.cpu_model)+' | '+r.vcpu+' | '+r.ram_gb+' | '+r.storage_gb+' | '+r.traffic_tb_per_30_days+' | '+r.price.toFixed(2)+' | '+r.availability+' |'),
    '',
    '[Live JSON]('+SOURCE+') · [Live CSV]('+SOURCE+'?format=csv) · [Website](https://clusterhosting.cloud/)',
    ''
  ]
  return lines.join('\n')
}

export async function sync(root=ROOT) {
  const response=await fetch(SOURCE,{signal:AbortSignal.timeout(20000),headers:{Accept:'application/json'},redirect:'error'})
  assert(response.ok,'Feed request failed: HTTP '+response.status)
  const snapshot=normalize(await response.json())
  const json=JSON.stringify(snapshot,null,2)+'\n'
  const day=snapshot.observed_at.slice(0,10)
  const data=resolve(root,'data')
  const history=resolve(data,'history')
  await mkdir(history,{recursive:true})
  // One observation per UTC day: keep the first successful capture.
  try { await writeFile(resolve(history,day+'.json'),json,{flag:'wx'}) }
  catch(e){if(e.code!=='EEXIST')throw e}
  await writeFile(resolve(data,'latest.json'),json)
  await writeFile(resolve(data,'latest.csv'),toCsv(snapshot.plans))
  await writeFile(resolve(root,'REPORT.md'),renderReport(snapshot))
  console.log('Captured '+snapshot.plans.length+' standard VPS plans at '+snapshot.observed_at)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await sync()
}
