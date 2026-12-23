// What the dots can turn back into, in order. `focus` is the point to keep when the screen
// is too narrow for the whole painting (0 to 1, from the left and from the top).
// `lift` strengthens the colour a little. `color` is the button's colour.
export const paintings = [
  { file: 'seurat.jpg', by: 'Georges Seurat', title: 'A Sunday on La Grande Jatte', year: '1884–86', color: '#6f8f3f', focus: [.66, .5], lift: 1.3 },
  { file: 'sunrise.jpg', by: 'Claude Monet', title: 'Impression, Sunrise', year: '1872', color: '#e8743b', focus: [.56, .5], lift: 1.25 },
  { file: 'starry.jpg', by: 'Vincent van Gogh', title: 'The Starry Night', year: '1889', color: '#2f55a4', focus: [.42, .5], lift: 1.1 },
  { file: 'parasol.jpg', by: 'Claude Monet', title: 'Woman with a Parasol', year: '1875', color: '#7fb2dc', focus: [.5, .42], lift: 1.2 },
  { file: 'renoir.jpg', by: 'Pierre-Auguste Renoir', title: 'Bal du moulin de la Galette', year: '1876', color: '#33406f', focus: [.42, .6], lift: 1.2 },
  { file: 'caillebotte.jpg', by: 'Gustave Caillebotte', title: 'Paris Street; Rainy Day', year: '1877', color: '#8b8a80', focus: [.70, .5], lift: 1.35 },
  { file: 'signac.jpg', by: 'Paul Signac', title: 'Portrait of Félix Fénéon', year: '1890', color: '#d9a521', focus: [.62, .5], lift: 1.1 },
  // Made for this site. Look for the guest who is not a person.
  { file: 'afternoon.jpg', by: '', title: 'An afternoon', year: '2026', color: '#8a4fa8', focus: [.42, .5], lift: 1.1 },
];
