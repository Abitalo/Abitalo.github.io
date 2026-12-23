// What the dots can turn back into, in order. `focus` is the point to keep when the screen
// is too narrow for the whole painting (0 to 1, from the left and from the top).
// `crop` is how much of its shape a wide screen may cut away, 1 for nothing.
// `lift` strengthens the colour a little. `color` is the button's colour.
export const paintings = [
  // Made for this site. Look for the guest who is not a person.
  { file: 'afternoon.jpg', by: '', title: 'An afternoon', year: '2026', color: '#8a4fa8', focus: [.48, .5], lift: 1.1 },
  { file: 'ivan.jpg', by: 'Ilya Repin', title: 'Ivan the Terrible and His Son Ivan', year: '1885', color: '#b23a2e', focus: [.5, .55], lift: 1.2 },
  { file: 'nighthawks.jpg', by: 'Edward Hopper', title: 'Nighthawks', year: '1942', color: '#2f7a63', focus: [.68, .5], lift: 1.15 },
  { file: 'hunters.jpg', by: 'Pieter Bruegel the Elder', title: 'The Hunters in the Snow', year: '1565', color: '#7f9c93', focus: [.36, .5], lift: 1.25 },
  { file: 'supper.jpg', by: 'Leonardo da Vinci', title: 'The Last Supper', year: '1495–98', color: '#4a6aa0', focus: [.5, .5], crop: 1, lift: 1.35 },
  { file: 'deer.jpg', by: '', title: 'The Deer King, Mogao Cave 257', year: 'Northern Wei', color: '#a4552f', focus: [.37, .5], lift: 1.35 },
  { file: 'qingming.jpg', by: 'Zhang Zeduan', title: 'Along the River During the Qingming Festival', year: '12th century', color: '#b08d57', focus: [.42, .5], lift: 1.05 },
  { file: 'meninas.jpg', by: 'Diego Velázquez', title: 'Las Meninas', year: '1656', color: '#d8c3a5', focus: [.5, .6], lift: 1.2 },
];
