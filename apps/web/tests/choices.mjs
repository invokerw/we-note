async function openList(combo) {
  await combo.click();
  const id = await combo.getAttribute('aria-controls');
  const list = combo.page().locator(`[role="listbox"][id=${JSON.stringify(id)}]`);
  await list.waitFor();
  return list;
}
export async function choose(combo, label) {
  const list = await openList(combo);
  await list.getByRole('option', {name: label, exact: typeof label === 'string'}).click();
  await list.waitFor({state:'hidden'});
}
export async function labels(combo, selected = false) {
  const list = await openList(combo);
  const options = await list.getByRole('option', selected ? {selected: true} : {}).allTextContents();
  await combo.press('Escape');
  await list.waitFor({state:'hidden'});
  return options;
}
