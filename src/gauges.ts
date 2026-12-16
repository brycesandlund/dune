// Keep the original pose and waterline (y=123 to 3) at every size.
const original = `M27 3 Q34 3 34 10 L33.6 14 Q32 18 30 19 L30.6 22
  L40 25 Q44 26 44.5 34 L45.5 44 Q47 47 47.7 54 L49 62 Q51 67 49 70
  Q46 72 45 67 L44 63 L40 53 L37 40 L35 52 L38 65 Q39 72 36 86
  L35.6 94 Q37 102 34.5 113 L35 117 L38 121 Q38 123 35 123 L29.5 123
  Q28.5 123 29 119 L30 114 L29 100 L29 89 L27 71 L25 89 L25 100
  L24 114 L25 119 Q25.5 123 24.5 123 L19 123 Q16 123 16 121 L19 117
  L19.5 113 Q17 102 18.4 94 L18 86 Q15 72 16 65 L19 52 L17 40 L14 53
  L10 63 L9 67 Q8 72 5 70 Q3 67 5 62 L6.3 54 Q7 47 8.5 44 L9.5 34
  Q10 26 14 25 L23.4 22 L24 19 Q22 18 20.4 14 L20 10 Q20 3 27 3 Z`

// Leave room for the blue fill in the wrists and ankles at heavier weights.
// Separate the feet slightly so the inner outlines don't run together.
const bold = `M27 3 Q34 3 34 10 L33.6 14 Q32 18 30 19 L30.6 22
  L41 25 Q46 26 47 34 L49 44 Q51 47 52 54 L53.5 62 Q55 67 53 70
  Q49 72 47.5 67 L46 63 L42.5 53 L37.5 40 L35.5 52 L39 65 Q41 72 39 86
  L39 94 Q40 102 38 113 L38.5 117 L42 121 Q42 123 39 123 L32 123
  Q30.5 123 31 119 L31.5 114 L31 100 L31 89 L27 71 L23 89 L23 100
  L22.5 114 L23 119 Q23.5 123 22 123 L15 123 Q12 123 12 121 L15.5 117
  L16 113 Q14 102 15 94 L15 86 Q13 72 15 65 L18.5 52 L16.5 40 L11.5 53
  L8 63 L6.5 67 Q5 72 1 70 Q-1 67 .5 62 L2 54 Q3 47 5 44 L7 34
  Q8 26 13 25 L23.4 22 L24 19 Q22 18 20.4 14 L20 10 Q20 3 27 3 Z`

export const gauges = [
  { name: 'Original', path: original, scale: 1, width: 2.35 },
  { name: 'Fine', path: original, scale: 1, width: 1.15 },
  { name: 'Bold', path: bold, scale: 1, width: 3.15 },
  { name: 'Heavy', path: bold, scale: 1, width: 4.2, edge: 2.6 },
  { name: 'Compact fine', path: original, scale: 0.78, width: 1.8 },
  { name: 'Compact bold', path: bold, scale: 0.78, width: 3.5, edge: 3 },
  { name: 'Large fine', path: original, scale: 1.24, width: 1.25 },
  { name: 'Large bold', path: bold, scale: 1.24, width: 3.1 },
  { name: 'Dark rim', path: original, scale: 1.08, width: 2.45, edge: 5.2 },
  { name: 'Wide', path: original, scale: 1.12, width: 2.1, breadth: 1.24, edge: 2.8 },
]
