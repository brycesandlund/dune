const starts =
  'Ad Ah Am As At Besh Bir Dar Daw Dih El Fa Far Had Hal Har Idr Ik Il Ir Jab Jah Jas Kah Kal Kas Khe Kir Lah Lam Mar Mas Mir Nef Nis Nur Om Or Qal Qas Rah Ram Rash Rih Sah Sal Shar Sih Sul Tal Taz Ur Ush Wah Yar Zal Zar Zay Zir'.split(
    ' ',
  )
const endings = {
  man: 'ad ahd ain al am an ar ash az eed eh el em en er es ibn id if il im in ir is iy om ud ul un ur'.split(
    ' ',
  ),
  woman:
    'a ah aya azi ea eila eir ela ema enna ia iha ila ima ina ira issa iya la li na rah ri sah sha ta una ya zah'.split(
      ' ',
    ),
}
export function givenName(sex: keyof typeof endings, index: number) {
  const ends = endings[sex]
  const n = index % (starts.length * ends.length)
  return starts[Math.floor(n / ends.length)] + ends[n % ends.length]
}

// Batch walkers, guards and their replicas share a stable post ID. Assign
// their names from it without putting street crowds on the network.
export function residentName(id: string) {
  let roll = 2166136261
  for (let i = 0; i < id.length; i++) roll = Math.imul(roll ^ id.charCodeAt(i), 16777619)
  return givenName(roll & 1 ? 'man' : 'woman', roll >>> 1)
}
