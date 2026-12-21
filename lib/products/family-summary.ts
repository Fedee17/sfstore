const SHOWN = 5;

/** «Negro, Verde, Acero y 3 más»: the values of its options, the first five. */
export function familyContext(options: { values: { label: string }[] }[]) {
  const labels = options.flatMap(option => option.values.map(value => value.label));
  if (!labels.length) return "Falta cargar los colores o modelos";
  const shown = labels.slice(0, SHOWN).join(", ");
  return labels.length > SHOWN ? `${shown} y ${labels.length - SHOWN} más` : shown;
}

/** The family's word for one of its products, from its first option: «Agregar color». */
export function familyItemWord(options: { name: string }[]) {
  const first = options[0]?.name.trim().toLowerCase();
  return options.length === 1 && first ? first : "variante";
}
