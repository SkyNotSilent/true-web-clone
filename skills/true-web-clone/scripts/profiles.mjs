// Extra densities replay the same touch journey. Their evidence must not
// overwrite the default mobile run or duplicate its discovered actions.
export const baseView = id => id.split('@')[0];

export function profiles({ extraMobileDpr = [] }) {
  if (!Array.isArray(extraMobileDpr) || extraMobileDpr.length > 3 ||
      new Set(extraMobileDpr).size !== extraMobileDpr.length ||
      extraMobileDpr.some(d => !Number.isFinite(d) || d <= 1 || d > 3 || Math.round(d * 100) / 100 !== d)) {
    throw new Error('extraMobileDpr needs up to three distinct numbers above 1 through 3 with at most two decimals');
  }
  return [
    { id: 'desktop', dpr: 1 },
    { id: 'mobile', dpr: 1 },
    ...extraMobileDpr.map(dpr => ({ id: 'mobile@' + dpr + 'x', dpr }))
  ];
}
