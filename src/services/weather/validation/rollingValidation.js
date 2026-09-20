// Rolling validation ANTI-OVERFITTING.
//
// I pesi non vanno mai valutati sugli stessi dati usati per tararli. Questi
// helper separano in modo esplicito training / validation / test e producono
// finestre rolling, cosi' gli aggiornamenti dei pesi restano stabili e onesti.

/**
 * Split sequenziale (rispetta l'ordine temporale) in training/validation/test.
 * @param {Array} items serie ordinata nel tempo
 * @param {{train?:number, validation?:number}} [ratios]
 */
export function splitPeriods(items, ratios = {}) {
  const list = Array.isArray(items) ? items : [];
  const train = ratios.train ?? 0.6;
  const validation = ratios.validation ?? 0.2;
  if (list.length === 0) return { train: [], validation: [], test: [] };
  const trainEnd = Math.floor(list.length * train);
  const validationEnd = trainEnd + Math.floor(list.length * validation);
  return {
    train: list.slice(0, trainEnd),
    validation: list.slice(trainEnd, validationEnd),
    test: list.slice(validationEnd),
  };
}

/**
 * Finestre rolling: ogni finestra ha train → validation → (test opzionale),
 * scorrendo di `step` campioni. Nessuna sovrapposizione train/test nella stessa finestra.
 */
export function rollingWindows(items, { trainSize, validationSize, testSize = 0, step = 1 } = {}) {
  const list = Array.isArray(items) ? items : [];
  const total = (trainSize || 0) + (validationSize || 0) + (testSize || 0);
  if (!(total > 0) || list.length < total) return [];
  const windows = [];
  for (let start = 0; start + total <= list.length; start += Math.max(1, step)) {
    windows.push({
      train: list.slice(start, start + trainSize),
      validation: list.slice(start + trainSize, start + trainSize + validationSize),
      test: testSize > 0 ? list.slice(start + trainSize + validationSize, start + total) : [],
    });
  }
  return windows;
}

/** Verifica che nessuna finestra mescoli training e test. */
export function windowsAreDisjoint(windows) {
  return (windows || []).every((w) => {
    const trainSet = new Set(w.train);
    const validationSet = new Set(w.validation);
    return w.test.every((item) => !trainSet.has(item) && !validationSet.has(item));
  });
}
