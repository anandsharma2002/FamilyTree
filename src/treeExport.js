export const buildConnections = people => {
  const byId = Object.fromEntries(people.map(person => [person.id, person]))
  const pairs = []
  people.forEach(person => (person.parents || []).forEach(id => {
    const parent = byId[id]
    if (parent) pairs.push([parent, person, 'parent'])
  }))
  people.forEach(person => {
    const partner = byId[person.partner]
    if (partner && person.id < partner.id) pairs.push([person, partner, 'partner'])
  })
  return pairs
}

// Keep raster exports crisp while staying inside browser canvas limits. SVG is
// still the lossless option when the full tree exceeds this pixel budget.
export const getRasterExportSize = (width, height, requestedScale = 4, maxPixels = 48_000_000, maxDimension = 16_384) => {
  const safeWidth = Math.max(1, Number(width) || 1)
  const safeHeight = Math.max(1, Number(height) || 1)
  const scale = Math.min(
    Math.max(1, Number(requestedScale) || 1),
    maxDimension / safeWidth,
    maxDimension / safeHeight,
    Math.sqrt(maxPixels / (safeWidth * safeHeight)),
  )
  return { width: Math.max(1, Math.floor(safeWidth * scale)), height: Math.max(1, Math.floor(safeHeight * scale)), scale }
}

const svgDimensions = svgText => {
  const root = svgText.match(/<svg\b[^>]*>/i)?.[0] || ''
  const read = name => Number(root.match(new RegExp(`\\b${name}=["']([\\d.]+)` , 'i'))?.[1])
  return { width: read('width') || 720, height: read('height') || 320 }
}

export const getCardDimensions = (people = [], fontSize = 10) => {
  const size = Math.max(2, Math.min(50, Number(fontSize) || 10))
  const longestName = Math.max(1, ...people.map(person => String(person.name || '').trim().length))
  const charsPerLine = Math.max(1, Math.floor(148 / (size * .58)))
  const estimatedLines = Math.max(1, Math.ceil(longestName / Math.max(1, charsPerLine * .9)))
  const cardHeight = Math.max(106, Math.ceil(76 + (estimatedLines + 1) * size * 1.2))
  return { cardWidth: 166, cardHeight, fontSize: size }
}

export const buildFamilyBranches = (people, cardWidth = 166, cardHeight = 106) => {
  const byId = new Map(people.map(person => [person.id, person]))
  const families = new Map()
  for (const child of people) {
    const parentIds = [...new Set((child.parents || []).filter(id => byId.has(id)))].sort()
    if (!parentIds.length) continue
    const key = parentIds.join('|')
    if (!families.has(key)) families.set(key, { parentIds, children: [] })
    families.get(key).children.push(child)
  }

  return [...families.values()].map(({ parentIds, children }) => {
    const parents = parentIds.map(id => byId.get(id)).filter(Boolean)
    const parentBottom = Math.max(...parents.map(parent => parent.y + cardHeight))
    const childTop = Math.min(...children.map(child => child.y))
    const sameParentRow = new Set(parents.map(parent => parent.y)).size === 1
    const sameChildRow = new Set(children.map(child => child.y)).size === 1
    if (!sameParentRow || !sameChildRow || childTop <= parentBottom) {
      const parentChildPaths = children.flatMap(child => parents.map(parent => {
        const parentX = parent.x + cardWidth / 2, childX = child.x + cardWidth / 2, mid = (parent.y + cardHeight + child.y) / 2
        return { parentId: parent.id, childId: child.id, d: `M ${parentX} ${parent.y + cardHeight} V ${mid} H ${childX} V ${child.y}` }
      }))
      return { key: parentIds.join('|'), trunkD: '', childPaths: [], parentChildPaths }
    }

    const mid = (parentBottom + childTop) / 2
    const parentXs = parents.map(parent => parent.x + cardWidth / 2)
    const childXs = children.map(child => child.x + cardWidth / 2)
    const minX = Math.min(...parentXs, ...childXs), maxX = Math.max(...parentXs, ...childXs)
    const trunkD = `${parents.map(parent => `M ${parent.x + cardWidth / 2} ${parent.y + cardHeight} V ${mid}`).join(' ')} M ${minX} ${mid} H ${maxX}`
    const childPaths = children.map(child => ({ childId: child.id, d: `M ${child.x + cardWidth / 2} ${mid} V ${child.y}` }))
    const parentChildPaths = parents.flatMap(parent => children.map(child => ({
      parentId: parent.id,
      childId: child.id,
      d: `M ${parent.x + cardWidth / 2} ${parent.y + cardHeight} V ${mid} H ${child.x + cardWidth / 2} V ${child.y}`,
    })))
    return { key: parentIds.join('|'), trunkD, childPaths, parentChildPaths }
  })
}

export const buildGenerations = people => {
  const generations = new Map()
  for (const person of people) {
    const partner = people.find(item => item.id === person.partner)
    if (!(person.parents || []).length && (!(partner?.parents || []).length)) generations.set(person.id, 0)
  }
  for (let pass = 0; pass <= people.length; pass++) {
    let changed = false
    for (const person of people) {
      if (generations.has(person.id)) continue
      const parents = person.parents || []
      if (parents.length && parents.every(id => generations.has(id))) {
        generations.set(person.id, Math.max(...parents.map(id => generations.get(id))) + 1)
        changed = true
      } else {
        const partner = people.find(item => item.id === person.partner)
        if (partner && generations.has(partner.id)) {
          generations.set(person.id, generations.get(partner.id))
          changed = true
        }
      }
    }
    if (!changed) break
  }
  for (const person of people) if (!generations.has(person.id)) generations.set(person.id, 0)
  return generations
}

// Repack each generation into evenly spaced partner units. Child rows are
// ordered by their parents' centers so branches stay close to their family.
export const formatTreeLayout = (people, generationGap = 200) => {
  if (!people.length) return people

  const generations = buildGenerations(people)
  const maxGeneration = Math.max(0, ...generations.values())
  const originalX = new Map(people.map(person => [person.id, Number(person.x) || 0]))
  const positionedX = new Map()
  const roots = people.filter(person => generations.get(person.id) === 0)
  const treeCenter = roots.length
    ? roots.reduce((sum, person) => sum + originalX.get(person.id) + 83, 0) / roots.length
    : people.reduce((sum, person) => sum + originalX.get(person.id) + 83, 0) / people.length
  const cardWidth = 166
  const cardGap = 48
  const partnerGap = 40

  for (let generation = 0; generation <= maxGeneration; generation++) {
    const row = people.filter(person => generations.get(person.id) === generation)
    const rowIds = new Set(row.map(person => person.id))
    const parent = new Map(row.map(person => [person.id, person.id]))
    const find = id => {
      let root = id
      while (parent.get(root) !== root) root = parent.get(root)
      while (parent.get(id) !== id) {
        const next = parent.get(id)
        parent.set(id, root)
        id = next
      }
      return root
    }
    const join = (a, b) => {
      const rootA = find(a), rootB = find(b)
      if (rootA !== rootB) parent.set(rootB, rootA)
    }
    row.forEach(person => {
      if (person.partner && rowIds.has(person.partner)) join(person.id, person.partner)
    })

    const unitsByRoot = new Map()
    row.forEach(person => {
      const root = find(person.id)
      if (!unitsByRoot.has(root)) unitsByRoot.set(root, [])
      unitsByRoot.get(root).push(person)
    })
    const units = [...unitsByRoot.values()].map(members => {
      members.sort((a, b) => originalX.get(a.id) - originalX.get(b.id))
      const parentIds = [...new Set(members.flatMap(person => person.parents || []))]
      const parentCenters = parentIds.map(id => {
        return (positionedX.get(id) ?? originalX.get(id) ?? 0) + cardWidth / 2
      }).filter(Number.isFinite)
      const oldCenter = members.reduce((sum, person) => sum + originalX.get(person.id) + cardWidth / 2, 0) / members.length
      const target = parentCenters.length
        ? parentCenters.reduce((sum, value) => sum + value, 0) / parentCenters.length
        : oldCenter
      const familyKey = members.map(person => [...(person.parents || [])].sort().join('|')).sort().join('::')
      return { members, target, oldCenter, familyKey }
    })

    const widthOf = unit => unit.members.length * cardWidth + Math.max(0, unit.members.length - 1) * partnerGap
    const familyClusters = new Map()
    units.forEach(unit => {
      const key = unit.familyKey || `roots:${unit.members.map(person => person.id).sort().join('|')}`
      if (!familyClusters.has(key)) familyClusters.set(key, { key, units: [], target: unit.target })
      familyClusters.get(key).units.push(unit)
    })
    const clusters = [...familyClusters.values()].map(cluster => {
      cluster.units.sort((a, b) => a.oldCenter - b.oldCenter)
      cluster.width = cluster.units.reduce((sum, unit) => sum + widthOf(unit), 0) + Math.max(0, cluster.units.length - 1) * cardGap
      cluster.target = cluster.units.reduce((sum, unit) => sum + unit.target, 0) / cluster.units.length
      cluster.desiredStart = cluster.target - cluster.width / 2
      return cluster
    }).sort((a, b) => a.target - b.target || a.key.localeCompare(b.key))

    let previousEnd = -Infinity
    for (const cluster of clusters) {
      cluster.start = Math.max(cluster.desiredStart, previousEnd + cardGap)
      previousEnd = cluster.start + cluster.width
    }
    const rowStart = clusters[0]?.start ?? treeCenter
    const rowEnd = clusters.at(-1) ? clusters.at(-1).start + clusters.at(-1).width : treeCenter
    const rowShift = treeCenter - (rowStart + rowEnd) / 2
    for (const cluster of clusters) {
      let cursor = cluster.start + rowShift
      for (const unit of cluster.units) {
        unit.members.forEach(person => {
          positionedX.set(person.id, cursor)
          cursor += cardWidth + (unit.members.length > 1 ? partnerGap : 0)
        })
        cursor -= unit.members.length > 1 ? partnerGap : 0
        cursor += cardGap
      }
    }
  }

  return people.map(person => ({
    ...person,
    x: positionedX.get(person.id) ?? originalX.get(person.id),
    y: 90 + (generations.get(person.id) || 0) * generationGap,
  }))
}

export const findLayoutConflicts = (people, connections) => {
  const nodeIds = new Set(), edgeIndexes = new Set()
  for (let i = 0; i < people.length; i++) for (let j = i + 1; j < people.length; j++) {
    const a = people[i], b = people[j]
    if (a.partner === b.id || b.partner === a.id) continue
    if (Math.abs(a.x - b.x) < 166 && Math.abs(a.y - b.y) < 106) { nodeIds.add(a.id); nodeIds.add(b.id) }
  }
  const segments = connections.map(([a, b, type]) => {
    if (type === 'partner') {
      const left = a.x <= b.x ? a : b, right = a.x <= b.x ? b : a
      return { endpoints: [a.id, b.id], parts: [[left.x + 166, left.y + 53, right.x, right.y + 53]] }
    }
    const x1 = a.x + 83, y1 = a.y + 106, x2 = b.x + 83, y2 = b.y, mid = (y1 + y2) / 2
    return { endpoints: [a.id, b.id], parts: [[x1,y1,x1,mid],[x1,mid,x2,mid],[x2,mid,x2,y2]] }
  })
  const crosses = (p1,p2,p3,p4) => {
    const orient=(ax,ay,bx,by,cx,cy)=>(by-ay)*(cx-bx)-(bx-ax)*(cy-by)
    const o1=orient(...p1,...p2,p3[0],p3[1]),o2=orient(...p1,...p2,p4[0],p4[1]),o3=orient(...p3,...p4,p1[0],p1[1]),o4=orient(...p3,...p4,p2[0],p2[1])
    const on=(a,b,p)=>p[0]>=Math.min(a[0],b[0])-0.01&&p[0]<=Math.max(a[0],b[0])+0.01&&p[1]>=Math.min(a[1],b[1])-0.01&&p[1]<=Math.max(a[1],b[1])+0.01
    return (o1*o2<0&&o3*o4<0)||(Math.abs(o1)<0.01&&on(p1,p2,p3))||(Math.abs(o2)<0.01&&on(p1,p2,p4))||(Math.abs(o3)<0.01&&on(p3,p4,p1))||(Math.abs(o4)<0.01&&on(p3,p4,p2))
  }
  for(let i=0;i<segments.length;i++) for(let j=i+1;j<segments.length;j++) {
    if(segments[i].endpoints.some(id=>segments[j].endpoints.includes(id))) continue
    if(segments[i].parts.some(p=>segments[j].parts.some(q=>crosses(p.slice(0,2),p.slice(2,4),q.slice(0,2),q.slice(2,4))))) { edgeIndexes.add(i); edgeIndexes.add(j) }
  }
  return { nodeIds, edgeIndexes }
}

const xmlText = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[char]))
const shortName = name => (name || '').trim()
const wrapName = (name, width, fontSize) => {
  const maxChars = Math.max(1, Math.floor(width / (fontSize * .58)))
  const words = shortName(name).split(/\s+/).filter(Boolean)
  const lines = []
  let line = ''
  for (const word of words) {
    if (word.length > maxChars) {
      if (line) lines.push(line), line = ''
      for (let start = 0; start < word.length; start += maxChars) lines.push(word.slice(start, start + maxChars))
    } else if (!line) line = word
    else if ((line + ' ' + word).length <= maxChars) line += ` ${word}`
    else { lines.push(line); line = word }
  }
  if (line) lines.push(line)
  return lines.length ? lines : ['']
}

export function makeExportSvg(people, connections = buildConnections(people), selectedId = null, textItems = [], cardFontSize = 10) {
  const { cardWidth: cardW, cardHeight: cardH, fontSize } = getCardDimensions(people, cardFontSize)
  const pad = 42, headerH = 72
  if (!people.length && !textItems.length) return `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="320" viewBox="0 0 720 320"><rect width="100%" height="100%" fill="#f7f9f6"/><text x="360" y="145" text-anchor="middle" font-family="Arial,sans-serif" font-size="26" font-weight="700" fill="#34443a">Our family tree</text><text x="360" y="178" text-anchor="middle" font-family="Arial,sans-serif" font-size="15" fill="#718174">Add your first family member to begin.</text></svg>`
  const minX = Math.min(...people.map(person => Number(person.x) || 0), ...textItems.map(item => Number(item.x) || 0))
  const minY = Math.min(...people.map(person => Number(person.y) || 0), ...textItems.map(item => Number(item.y) || 0))
  const maxX = Math.max(...people.map(person => (Number(person.x) || 0) + cardW), ...textItems.map(item => (Number(item.x) || 0) + Math.max(60, String(item.text || '').length * (Number(item.fontSize) || 24) * .62)))
  const maxY = Math.max(...people.map(person => (Number(person.y) || 0) + cardH), ...textItems.map(item => (Number(item.y) || 0) + (Number(item.fontSize) || 24) * 1.7))
  const width = maxX - minX + pad * 2, height = maxY - minY + pad * 2 + headerH
  const ox = pad - minX, oy = pad + headerH - minY
  const familyLines = buildFamilyBranches(people, cardW, cardH).map(branch => {
    const paths = branch.trunkD
      ? [branch.trunkD, ...branch.childPaths.map(edge => edge.d)]
      : branch.parentChildPaths.map(edge => edge.d)
    return paths.map(d => `<path d="${d}" transform="translate(${ox} ${oy})" fill="none" stroke="#9eae9f" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`).join('')
  }).join('')
  const partnerLines = connections.filter(([, , type]) => type === 'partner').map(([a, b]) => {
    const left = a.x <= b.x ? a : b, right = a.x <= b.x ? b : a
    const x1 = (Number(left.x) || 0) + cardW, x2 = Number(right.x) || 0
    const y1 = (Number(left.y) || 0) + cardH / 2, y2 = (Number(right.y) || 0) + cardH / 2
    return `<path d="M ${x1 + ox} ${y1 + oy} L ${x2 + ox} ${y2 + oy}" fill="none" stroke="#d39a95" stroke-width="2" stroke-dasharray="6 5" stroke-linecap="round"/>`
  }).join('')
  const lines = familyLines + partnerLines
  const nodes = people.map(person => {
    const x = (Number(person.x) || 0) + ox, y = (Number(person.y) || 0) + oy
    const selected = person.id === selectedId, male = person.gender === 'Male'
    const initials = (person.name || '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map(word => word[0]).join('').toUpperCase()
    const dates = [person.birth, person.death].filter(Boolean).join(' – ') || ' '
    const nameLines = wrapName(person.name, cardW - 18, fontSize)
    const nameY = y + 54 + fontSize, nameStep = fontSize * 1.15
    const nameText = nameLines.map((line, index) => `<tspan x="${x + cardW / 2}" dy="${index ? nameStep : 0}">${xmlText(line)}</tspan>`).join('')
    const datesY = nameY + (nameLines.length - 1) * nameStep + fontSize + 10
    return `<g><rect x="${x}" y="${y}" width="${cardW}" height="${cardH}" rx="11" fill="#ffffff" stroke="${selected ? '#7b9b7d' : '#dce5db'}" stroke-width="${selected ? '2' : '1.5'}"/><circle cx="${x + cardW / 2}" cy="${y + 29}" r="16" fill="${male ? '#edf1f5' : '#eff4ec'}" stroke="${male ? '#d5dfe7' : '#dce7d8'}"/><text x="${x + cardW / 2}" y="${y + 33}" text-anchor="middle" font-family="Arial,sans-serif" font-size="10" font-weight="700" fill="${male ? '#58738b' : '#557551'}">${xmlText(initials)}</text><text x="${x + cardW / 2}" y="${nameY}" text-anchor="middle" font-family="Arial,sans-serif" font-size="${fontSize}" font-weight="700" fill="#34443a">${nameText}</text><text x="${x + cardW / 2}" y="${datesY}" text-anchor="middle" font-family="Arial,sans-serif" font-size="10" fill="#879287">${xmlText(dates)}</text></g>`
  }).join('')
  const annotations = textItems.map(item => {
    const x = (Number(item.x) || 0) + ox, y = (Number(item.y) || 0) + oy, size = Math.max(10, Number(item.fontSize) || 24), content = String(item.text || '')
    const rows = content.split('\n'), boxWidth = Math.max(60, ...rows.map(row => row.length * size * .62)), boxHeight = rows.length * size * 1.3
    const bg = item.bgColor && item.bgColor !== 'transparent' ? `<rect x="${x}" y="${y}" width="${boxWidth + 16}" height="${boxHeight + 10}" rx="5" fill="${xmlText(item.bgColor)}"/>` : ''
    const textRows = rows.map((row, index) => `<tspan x="${x + 8}" dy="${index ? size * 1.3 : size}">${xmlText(row)}</tspan>`).join('')
    return `<g>${bg}<text x="${x + 8}" y="${y + 3}" font-family="Georgia,serif" font-size="${size}" font-weight="600" fill="${xmlText(item.textColor || '#26342c')}">${textRows}</text></g>`
  }).join('')
  const metadata = xmlText(JSON.stringify({ format: 'family-tree', version: 1, people, selectedId, textItems, cardFontSize: fontSize }))
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="tree-title tree-description"><title id="tree-title">Our family tree</title><desc id="tree-description">A family tree with ${people.length} people and ${connections.length} relationships.</desc><metadata id="family-tree-data">${metadata}</metadata><rect width="100%" height="100%" fill="#f7f9f6"/><text x="${pad}" y="37" font-family="Georgia,serif" font-size="25" font-weight="700" fill="#34443a">${xmlText('Our family tree')}</text><text x="${pad}" y="57" font-family="Arial,sans-serif" font-size="11" fill="#718174">${people.length} ${people.length === 1 ? 'person' : 'people'} · Family story</text>${lines}${nodes}${annotations}</svg>`
}

export function makeExportHtml(svgText) {
  const { width, height } = svgDimensions(svgText)
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=5,user-scalable=yes,viewport-fit=cover"><title>Our family tree</title><style>*{box-sizing:border-box}html,body{margin:0;min-height:100%;font-family:Arial,sans-serif;color:#34443a;background:#edf2ec}.toolbar{position:sticky;top:0;z-index:2;display:flex;align-items:center;justify-content:center;gap:8px;padding:10px;background:#f7f9f6ee;border-bottom:1px solid #dce5db;backdrop-filter:blur(8px)}.toolbar button{min-height:38px;padding:0 13px;border:1px solid #cbd8cb;border-radius:8px;background:#fff;color:#34443a;font:600 14px Arial,sans-serif}.toolbar button:active{background:#e9f0e8}.zoom-label{min-width:48px;text-align:center;font-size:13px;color:#66766b}.viewport{height:calc(100vh - 59px);height:calc(100dvh - 59px);overflow:auto;overscroll-behavior:contain;touch-action:pan-x pan-y;padding:20px}.sheet{width:${width}px;min-height:${height}px;margin:0 auto;background:#f7f9f6;border:1px solid #dce5db;box-shadow:0 8px 30px #34443a12}.sheet svg{display:block;width:${width}px;height:auto;max-width:none}@media(max-width:600px){.viewport{padding:12px}.sheet{margin:0}}@media print{.toolbar{display:none}.viewport{height:auto;overflow:visible;padding:0}.sheet{margin:0;border:0;box-shadow:none}}</style></head><body><header class="toolbar" aria-label="Tree viewing controls"><button type="button" id="zoom-out" aria-label="Zoom out">−</button><span class="zoom-label" id="zoom-label">100%</span><button type="button" id="zoom-in" aria-label="Zoom in">+</button><button type="button" id="fit-tree">Fit tree</button><button type="button" id="actual-size">100%</button></header><main class="viewport" id="viewport"><div class="sheet" id="sheet">${svgText}</div></main><script>(()=>{const svg=document.querySelector('.sheet svg'),sheet=document.getElementById('sheet'),viewport=document.getElementById('viewport'),label=document.getElementById('zoom-label');if(!svg)return;const baseWidth=${width},baseHeight=${height};let scale=1;const apply=()=>{const w=Math.round(baseWidth*scale);svg.style.width=w+'px';svg.style.height='auto';sheet.style.width=w+'px';sheet.style.minHeight=Math.round(baseHeight*scale)+'px';label.textContent=Math.round(scale*100)+'%'};document.getElementById('zoom-in').onclick=()=>{scale=Math.min(8,scale*1.25);apply()};document.getElementById('zoom-out').onclick=()=>{scale=Math.max(.1,scale/1.25);apply()};document.getElementById('actual-size').onclick=()=>{scale=1;apply()};document.getElementById('fit-tree').onclick=()=>{scale=Math.min(1,(viewport.clientWidth-24)/baseWidth,(viewport.clientHeight-24)/baseHeight);apply();viewport.scrollTo({top:0,left:0,behavior:'smooth'})};apply()})()<\/script></body></html>`
}

export function makePrintHtml(svgText) {
  const { width, height } = svgDimensions(svgText)
  const pageWidthMm = (width * 25.4 / 96).toFixed(2)
  const pageHeightMm = (height * 25.4 / 96).toFixed(2)
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Our family tree — large format</title><style>*{box-sizing:border-box}html,body{margin:0;padding:0;font-family:Arial,sans-serif}body{width:${width}px;min-height:${height}px}svg{display:block;width:${width}px;height:${height}px;max-width:none}@page{size:${pageWidthMm}mm ${pageHeightMm}mm;margin:0}@media screen{body{margin:24px auto;box-shadow:0 4px 28px #34443a22}}</style></head><body>${svgText}<script>window.onload=()=>window.print()<\/script></body></html>`
}
