// Zentrale Werte: hier Wege und Jahreszeiten anpassen
export const ROADS = {
  1: { name: 'Trampelpfad', mult: 1.15, cost: {} },
  2: { name: 'Schotterweg', mult: 1.33, cost: { stone: 1 } },
  3: { name: 'Pflasterweg', mult: 1.5, cost: { stone: 2 } }
};
export const SEASON_DAYS = 30;
export const SEASONS = [
  { name: 'Frühling', grass: '#a5d47c', hill: '#b9e292', leaf: null },
  { name: 'Sommer', grass: '#8fc466', hill: '#a3d279', leaf: null },
  { name: 'Herbst', grass: '#b9b866', hill: '#cbc478', leaf: ['#e8903c', '#cf4f3a', '#e8c34a'] },
  { name: 'Winter', grass: '#e8eef2', hill: '#f6f9fb', leaf: ['#dfe8ee', '#c9d6de', '#eef3f6'] }
];
