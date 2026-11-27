import assert from 'node:assert/strict'
import { normalize, toCsv, renderReport } from './sync.mjs'

const now=new Date('2026-11-27T20:00:00Z')
const timestamp=now.toISOString()
const row={id:'core-start',name:'Core Start',family:'Core VPS',product_type:'VPS',virtualization:'KVM',country_code:'DE',city:'Frankfurt',datacenter:'Cogent DC',cpu_model:'Intel Xeon E5-2697 v2',ram_type:'DDR3 ECC',storage_type:'RAID1 NVMe',uplink:'1 Gbit',ipv6_prefix:'/64',currency:'EUR',price_scope:'base_vps',product_url:'https://clusterhosting.cloud/core-vps/core-start/',order_url:'https://panel.clusterhosting.cloud/order/70694d71-1a75-4bf1-b212-967bdb2f411f',vcpu:1,ram_gb:6,storage_gb:40,traffic_tb_per_30_days:5,ipv4_count:1,price:3.49,billing_days:30,availability:'available',in_stock:true,stock_checked_at:timestamp,private_field:'NOT_PUBLIC'}
const fixture={schema_version:1,provider:'ClusterHosting',website:'https://clusterhosting.cloud',generated_at:timestamp,stock_checked_at:timestamp,stock_response_valid:true,plans:[row],private_field:'NOT_PUBLIC'}
const valid=normalize(fixture,now)
assert.equal(valid.plans.length,1)
assert.equal(valid.plans[0].in_stock,true)
assert.equal(valid.plans[0].price,3.49)
assert.equal(valid.plans[0].billing_days,30)
assert.ok(!JSON.stringify(valid).includes('NOT_PUBLIC'))
for (const [state,expected] of [['available',true],['backorder',false],['soldout',false],['configure',null],['check',null],['unknown',null],['unexpected',null]]) {
  const value=normalize({...fixture,plans:[{...row,availability:state}]},now)
  assert.equal(value.plans[0].in_stock,expected)
}
for (const feed of [{...fixture,stock_response_valid:false},{...fixture,stock_checked_at:null},{...fixture,stock_checked_at:'2026-11-27T19:00:00Z'}]) {
  const value=normalize(feed,now)
  assert.equal(value.plans[0].availability,'unknown')
  assert.equal(value.plans[0].in_stock,null)
}
assert.throws(()=>normalize({...fixture,generated_at:'2026-11-27T19:00:00Z'},now))
assert.throws(()=>normalize({...fixture,plans:[]},now))
assert.throws(()=>normalize({...fixture,plans:[row,row]},now))
assert.throws(()=>normalize({...fixture,plans:[{...row,price:-1}]},now))
assert.throws(()=>normalize({...fixture,plans:[{...row,product_url:'https://example.com/'}]},now))
assert.throws(()=>normalize({...fixture,plans:[{...row,billing_days:360}]},now))
assert.equal(toCsv([{name:'A,"B"',in_stock:null}]),'"name","in_stock"\r\n"A,""B""",""\r\n')
assert.match(renderReport(valid),/€3\.49/)
assert.match(renderReport(valid),/not an independent market comparison/)
assert.match(renderReport(normalize({...fixture,stock_response_valid:false},now)),/No confirmed available plan/)
console.log('Public catalogue tests passed: schema, price, stock states, freshness, allowlist, CSV and report.')
