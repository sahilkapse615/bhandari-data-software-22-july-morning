/**
 * Formats a date string (YYYY-MM-DD), Date object, or Firestore Timestamp
 * into DD/MM/YYYY format.
 */
export function formatDate(input: any): string {
  if (!input) return "-";

  // If input is a Firestore Timestamp (has toDate or seconds)
  if (typeof input === "object" && input !== null) {
    if (typeof input.toDate === "function") {
      try {
        const d = input.toDate();
        return formatDateObject(d);
      } catch (e) {}
    } else if (typeof input.seconds === "number") {
      try {
        const d = new Date(input.seconds * 1000);
        return formatDateObject(d);
      } catch (e) {}
    }
  }

  // If input is a Date object
  if (input instanceof Date) {
    return formatDateObject(input);
  }

  // If input is a string
  if (typeof input === "string") {
    // Check if it is in YYYY-MM-DD format (or similar split by dash)
    const matchDash = input.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (matchDash) {
      const [_, year, month, day] = matchDash;
      return `${day}/${month}/${year}`;
    }

    // Try parsing as normal date string
    const parsed = Date.parse(input);
    if (!isNaN(parsed)) {
      return formatDateObject(new Date(parsed));
    }
    
    return input; // fallback
  }

  return "-";
}

function formatDateObject(d: Date): string {
  const day = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const year = d.getFullYear();
  return `${day}/${month}/${year}`;
}
