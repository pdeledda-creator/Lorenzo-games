export const carCatalog = [
  { id: 'thunder', name: 'Thunder', level: 1 },
  { id: 'vortex', name: 'Vortex', level: 5 },
];

export function equippedCar(id, level) {
  return carCatalog.find(car => car.id === id && car.level <= level) ?? carCatalog[0];
}
