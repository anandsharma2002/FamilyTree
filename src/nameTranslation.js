const englishNames = {
  eleanor: 'एलेनोर', whitmore: 'व्हिटमोर', arthur: 'आर्थर', margaret: 'मार्गरेट',
  ellis: 'एलिस', james: 'जेम्स', clara: 'क्लारा', daniel: 'डैनियल', rose: 'रोज़',
  oliver: 'ओलिवर', sophie: 'सोफी', carter: 'कार्टर', mia: 'मिया', noah: 'नोआ',
  henry: 'हेनरी', anand: 'आनंद', sharma: 'शर्मा', raj: 'राज', priya: 'प्रिया',
  amit: 'अमित', neha: 'नेहा', rahul: 'राहुल', anita: 'अनीता', rohan: 'रोहन',
}
const hindiNames = Object.fromEntries(Object.entries(englishNames).map(([en, hi]) => [hi, en[0].toUpperCase() + en.slice(1)]))
const latinTokens = [
  ['chh', 'छ'], ['ksh', 'क्ष'], ['sh', 'श'], ['ch', 'च'], ['kh', 'ख'], ['gh', 'घ'], ['th', 'थ'], ['dh', 'ध'], ['ph', 'फ'], ['bh', 'भ'], ['ng', 'ङ'], ['ny', 'ञ'], ['wh', 'व्ह'], ['aa', 'आ'], ['ee', 'ई'], ['ii', 'ई'], ['oo', 'ऊ'], ['ai', 'ऐ'], ['au', 'औ'],
  ['a', 'अ'], ['b', 'ब'], ['c', 'क'], ['d', 'द'], ['e', 'ए'], ['f', 'फ'], ['g', 'ग'], ['h', 'ह'], ['i', 'इ'], ['j', 'ज'], ['k', 'क'], ['l', 'ल'], ['m', 'म'], ['n', 'न'], ['o', 'ओ'], ['p', 'प'], ['q', 'क'], ['r', 'र'], ['s', 'स'], ['t', 'त'], ['u', 'उ'], ['v', 'व'], ['w', 'व'], ['x', 'क्स'], ['y', 'य'], ['z', 'ज़'],
].sort((a, b) => b[0].length - a[0].length)
const vowelSigns = { अ: '', आ: 'ा', इ: 'ि', ई: 'ी', उ: 'ु', ऊ: 'ू', ए: 'े', ऐ: 'ै', ओ: 'ो', औ: 'ौ' }
const hindiLetters = {
  अ:'a', आ:'aa', इ:'i', ई:'ee', उ:'u', ऊ:'oo', ऋ:'ri', ए:'e', ऐ:'ai', ओ:'o', औ:'au',
  क:'k', ख:'kh', ग:'g', घ:'gh', ङ:'ng', च:'ch', छ:'chh', ज:'j', झ:'jh', ञ:'ny',
  ट:'t', ठ:'th', ड:'d', ढ:'dh', ण:'n', त:'t', थ:'th', द:'d', ध:'dh', न:'n',
  प:'p', फ:'ph', ब:'b', भ:'bh', म:'m', य:'y', र:'r', ल:'l', व:'v', श:'sh', ष:'sh', स:'s', ह:'h', ळ:'l', ज़:'z', फ़:'f', ख़:'kh', ग़:'gh',
}
const vowelLatin = { 'ा':'a', 'ि':'i', 'ी':'ee', 'ु':'u', 'ू':'oo', 'ृ':'ri', 'े':'e', 'ै':'ai', 'ो':'o', 'ौ':'au', 'ं':'n', 'ँ':'n', 'ः':'h', '्':'' }
const devanagari = /[\u0900-\u097F]/u

function toHindiWord(word) {
  const known = englishNames[word.toLocaleLowerCase()]
  if (known) return known
  const source = word.toLocaleLowerCase().replace(/[^a-z]/g, '')
  if (!source) return word
  let out = '', lastConsonant = false
  for (let i = 0; i < source.length;) {
    const match = latinTokens.find(([token]) => source.startsWith(token, i))
    if (!match) { i++; continue }
    const [token, letter] = match
    i += token.length
    if ('अआइईउऊएऐओऔ'.includes(letter)) {
      if (lastConsonant) {
        const base = out.slice(-1)
        out = out.slice(0, -1) + base + (vowelSigns[letter] || '')
      } else out += letter
      lastConsonant = false
    } else {
      out += letter
      lastConsonant = true
    }
  }
  return out || word
}

function toEnglishWord(word) {
  const known = hindiNames[word]
  if (known) return known
  let out = ''
  for (const char of word) {
    if (char === '़') continue
    if (char === '्') { out = out.replace(/a$/, ''); continue }
    if (char === 'ा') { out += 'a'; continue }
    if (char === 'ि') { out = out.replace(/a$/, '') + 'i'; continue }
    if (char === 'ी') { out = out.replace(/a$/, '') + 'ee'; continue }
    if (char === 'ु') { out = out.replace(/a$/, '') + 'u'; continue }
    if (char === 'ू') { out = out.replace(/a$/, '') + 'oo'; continue }
    if (char === 'े') { out = out.replace(/a$/, '') + 'e'; continue }
    if (char === 'ै') { out = out.replace(/a$/, '') + 'ai'; continue }
    if (char === 'ो') { out = out.replace(/a$/, '') + 'o'; continue }
    if (char === 'ौ') { out = out.replace(/a$/, '') + 'au'; continue }
    if (char === 'ं' || char === 'ँ') { out += 'n'; continue }
    if (char === 'ः') { out += 'h'; continue }
    const letter = hindiLetters[char]
    if (letter) out += letter + ('अआइईउऊऋएऐओऔ'.includes(char) ? '' : 'a')
    else out += char
  }
  out = out.replace(/a$/,'')
  return out ? out[0].toUpperCase() + out.slice(1) : word
}

export function namesAreHindi(people = [], selectedId = null) {
  const names = people.map(person => person.name || '').filter(Boolean)
  if (!names.length) return false
  const hindiCount = names.filter(name => devanagari.test(name)).length
  if (hindiCount === 0) return false
  if (hindiCount === names.length) return true
  return devanagari.test(people.find(person => person.id === selectedId)?.name || '') || hindiCount > names.length / 2
}

export function translateName(name, toHindi) {
  if (!name) return name
  return name.replace(/[\p{L}\p{M}]+/gu, word => {
    if (toHindi && devanagari.test(word)) return word
    if (!toHindi && !devanagari.test(word)) return word
    return toHindi ? toHindiWord(word) : toEnglishWord(word)
  })
}
