import test from 'node:test'
import assert from 'node:assert/strict'
import { buildConnections, buildGenerations, findLayoutConflicts, getRasterExportSize, makeExportHtml, makeExportSvg, makePrintHtml } from './treeExport.js'

const people = [
  { id: 'a', name: 'Avery Root', gender: 'Female', birth: '1940', x: 20, y: 10, partner: 'b', parents: [] },
  { id: 'b', name: 'Bailey Root', gender: 'Male', birth: '1938', x: 220, y: 10, partner: 'a', parents: [] },
  { id: 'c', name: 'Casey <Child>', gender: 'Non-binary', birth: '1970', x: 120, y: 210, parents: ['a', 'b'] },
]

test('SVG export includes each person and every relationship with embedded styles', () => {
  const connections = buildConnections(people)
  const svg = makeExportSvg(people, connections, 'c')
  assert.equal((svg.match(/<g>/g) || []).length, people.length)
  assert.equal(connections.length, 3)
  assert.match(svg, /Avery Root/)
  assert.match(svg, /Bailey Root/)
  assert.match(svg, /Casey &lt;Child&gt;/)
  assert.match(svg, /stroke="#9eae9f"/)
  assert.match(svg, /stroke="#d39a95"/)
  assert.doesNotMatch(svg, /class="(?:tree-svg|family-line|partner-line)/)
  assert.match(svg, /viewBox="0 0 \d+ \d+"/)
})

test('empty tree exports a readable standalone SVG', () => {
  const svg = makeExportSvg([])
  assert.match(svg, /<svg xmlns=/)
  assert.match(svg, /Add your first family member to begin\./)
})

test('HTML export preserves native tree dimensions and provides mobile zoom controls', () => {
  const svg = makeExportSvg(people)
  const html = makeExportHtml(svg)
  const printable = makePrintHtml(svg)
  assert.match(html, /<main class="viewport"/)
  assert.match(html, /Casey &lt;Child&gt;/)
  assert.match(html, /maximum-scale=5,user-scalable=yes/)
  assert.match(html, /id="zoom-in"/)
  assert.match(html, /id="fit-tree"/)
  assert.match(html, /id="actual-size"/)
  assert.match(html, /let scale=1/)
  assert.match(printable, /@page\{size:\d+\.\d+mm \d+\.\d+mm;margin:0\}/)
  assert.match(printable, /large format/)
  assert.match(printable, /<svg xmlns=/)
})

test('raster export size supports high resolution while respecting canvas limits', () => {
  assert.deepEqual(getRasterExportSize(500, 300, 4), { width: 2000, height: 1200, scale: 4 })
  assert.deepEqual(getRasterExportSize(100, 100, 12), { width: 1200, height: 1200, scale: 12 })
  assert.deepEqual(getRasterExportSize(100, 100, 16), { width: 1600, height: 1600, scale: 16 })
  const large = getRasterExportSize(3000, 1800, 8)
  assert.ok(large.scale > 1 && large.scale < 8)
  assert.ok(large.width * large.height <= 48_000_000)
  assert.ok(large.width <= 16_384 && large.height <= 16_384)
})

test('partners inherit their family generation and each child generation stays level', () => {
  const generations = buildGenerations(people)
  assert.equal(generations.get('a'), 0)
  assert.equal(generations.get('b'), 0)
  assert.equal(generations.get('c'), 1)
  const withPartner = [...people, { id: 'd', name: 'Drew Partner', partner: 'c', parents: [] }]
  assert.equal(buildGenerations(withPartner).get('d'), 1)
})

test('overlapping node and crossing edge conflicts clear after spacing them apart', () => {
  const family = [
    { id: 'a', x: 0, y: 0, parents: [] }, { id: 'b', x: 300, y: 200, parents: ['a'] },
    { id: 'c', x: 300, y: 0, parents: [] }, { id: 'd', x: 0, y: 200, parents: ['c'] },
  ]
  const edges = buildConnections(family)
  const conflict = findLayoutConflicts(family, edges)
  assert.ok(conflict.edgeIndexes.has(0))
  assert.ok(conflict.edgeIndexes.has(1))
  const separated = family.map(person => person.id === 'c' || person.id === 'd' ? { ...person, x: person.x + 900 } : person)
  assert.equal(findLayoutConflicts(separated, buildConnections(separated)).edgeIndexes.size, 0)
  const overlap = findLayoutConflicts([{id:'x',x:0,y:0},{id:'y',x:20,y:0}],[])
  assert.deepEqual([...overlap.nodeIds].sort(), ['x','y'])
})
