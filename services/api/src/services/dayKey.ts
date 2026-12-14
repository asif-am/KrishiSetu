/** Local calendar day as YYYY-MM-DD. One helper so alert ids and stored
 *  notification rows always use the same day. */
export const dayKey = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
