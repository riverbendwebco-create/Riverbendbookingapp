/** 4550 to "45.50", 3000 to "30". */
export const dollars = (cents: number | null | undefined) => (cents == null ? "" : cents % 100 === 0 ? String(cents / 100) : (cents / 100).toFixed(2));
export const wholeNumber = (text: string) => (/^\d+$/.test(text.trim()) ? Number(text.trim()) : null);
