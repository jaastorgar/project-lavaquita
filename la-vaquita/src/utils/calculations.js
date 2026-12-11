export const TZ = "America/Santiago";

const monthFormatter = new Intl.DateTimeFormat("es-CL", {
  timeZone: TZ,
  month: "long",
  year: "numeric",
});

const dayFormatter = new Intl.DateTimeFormat("es-CL", {
  timeZone: TZ,
  weekday: "long",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const timeFormatter = new Intl.DateTimeFormat("es-CL", {
  timeZone: TZ,
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

const yearFormatter = new Intl.DateTimeFormat("es-CL", {
  timeZone: TZ,
  year: "numeric",
});

const shortDateFormatter = new Intl.DateTimeFormat("es-CL", {
  timeZone: TZ,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

export function formatCurrency(amount) {
  const num = Number(amount ?? 0);
  const abs = Math.abs(num).toLocaleString("es-CL");
  return num < 0 ? `-$${abs}` : `$${abs}`;
}

export function formatCoinCount(qty) {
  const count = Number(qty ?? 0);
  return `${count.toLocaleString("es-CL")} ${Math.abs(count) === 1 ? "moneda" : "monedas"}`;
}

export function formatMonth(dt) {
  return monthFormatter.format(dt);
}

export function formatDay(dt) {
  return dayFormatter.format(dt);
}

export function formatTime(dt) {
  return timeFormatter.format(dt);
}

export function getYearInTz(dt = new Date()) {
  return yearFormatter.format(dt);
}

export function formatShortDate(dt) {
  if (!dt || Number.isNaN(dt.getTime())) return "";
  return shortDateFormatter.format(dt);
}

export function calculateCurrentPeriodSummary(pendingRecords = [], openDeposits = []) {
  let depositedTotal = 0;
  let depositsCount = 0;

  for (const d of openDeposits) {
    if (d.closure_id != null) continue;
    depositedTotal += Number(d.amount ?? 0);
    depositsCount += 1;
  }

  let inPiggyBankTotal = 0;
  let pendingMovements = 0;

  for (const r of pendingRecords) {
    if (r.deposit_id != null || r.closure_id != null) continue;
    inPiggyBankTotal += Number(r.subtotal ?? 0);
    pendingMovements += 1;
  }

  return {
    depositedTotal,
    depositsCount,
    inPiggyBankTotal,
    pendingMovements,
    total: depositedTotal + inPiggyBankTotal,
  };
}

export function buildClosureLabel(existingClosures = [], now = new Date()) {
  const baseYear = getYearInTz(now);
  const labels = new Set(existingClosures.map((c) => String(c.label)));
  if (!labels.has(baseYear)) return baseYear;

  let suffix = 2;
  while (labels.has(`${baseYear} (${suffix})`)) {
    suffix += 1;
  }
  return `${baseYear} (${suffix})`;
}

export function calculateTotalGeneral(coins = []) {
  return coins.reduce((sum, c) => sum + Number(c.total ?? 0), 0);
}

export function getDepositedTotalForYear(deposits = [], targetYear = getYearInTz()) {
  const target = String(targetYear);
  let total = 0;

  for (const d of deposits) {
    const dt = new Date(d.created_at);
    if (Number.isNaN(dt.getTime())) continue;
    if (getYearInTz(dt) === target) {
      total += Number(d.amount ?? 0);
    }
  }

  return total;
}

export function groupRecordsByYear(records = []) {
  const byYear = new Map();

  for (const r of records) {
    const dt = new Date(r.created_at);
    if (Number.isNaN(dt.getTime())) continue;

    const year = getYearInTz(dt);
    const current = byYear.get(year) || { year, total: 0, movements: 0 };
    current.total += Number(r.subtotal ?? 0);
    current.movements += 1;
    byYear.set(year, current);
  }

  return Array.from(byYear.values()).sort((a, b) => Number(b.year) - Number(a.year));
}

/**
 * Trazabilidad anual con cierre estricto al 31 de diciembre (23:59:59 America/Santiago).
 * - deposits: depósitos realizados en cada año (conservan la trazabilidad aunque la alcancía vuelva a $0).
 * - pendingRecords: movimientos de monedas aún en alcancía (deposit_id IS NULL).
 * Así nunca se pierde el ahorro al depositar ni se duplica el conteo.
 */
export function groupAnnualTraceability(pendingRecords = [], deposits = []) {
  const byYear = new Map();

  const ensureYear = (year) => {
    if (!byYear.has(year)) {
      byYear.set(year, {
        year,
        depositedTotal: 0,
        depositsCount: 0,
        inPiggyBankTotal: 0,
        pendingMovements: 0,
        total: 0,
      });
    }
    return byYear.get(year);
  };

  for (const d of deposits) {
    const dt = new Date(d.created_at);
    if (Number.isNaN(dt.getTime())) continue;

    const year = getYearInTz(dt);
    const entry = ensureYear(year);
    entry.depositedTotal += Number(d.amount ?? 0);
    entry.depositsCount += 1;
  }

  for (const r of pendingRecords) {
    // Seguridad extra por si se pasan registros ya depositados
    if (r.deposit_id != null) continue;
    const dt = new Date(r.created_at);
    if (Number.isNaN(dt.getTime())) continue;

    const year = getYearInTz(dt);
    const entry = ensureYear(year);
    entry.inPiggyBankTotal += Number(r.subtotal ?? 0);
    entry.pendingMovements += 1;
  }

  for (const entry of byYear.values()) {
    entry.total = entry.depositedTotal + entry.inPiggyBankTotal;
  }

  return Array.from(byYear.values()).sort((a, b) => Number(b.year) - Number(a.year));
}

export function buildHistoryFeed(records = [], deposits = []) {
  const combined = [];

  for (const r of records) {
    const dt = new Date(r.created_at);
    if (Number.isNaN(dt.getTime())) continue;
    combined.push({
      ...r,
      type: "record",
      feedKey: `record-${r.id}`,
      _ts: dt.getTime(),
    });
  }

  for (const d of deposits) {
    const dt = new Date(d.created_at);
    if (Number.isNaN(dt.getTime())) continue;
    combined.push({
      ...d,
      type: "deposit",
      feedKey: `deposit-${d.id}`,
      _ts: dt.getTime(),
    });
  }

  combined.sort((a, b) => {
    if (b._ts !== a._ts) return b._ts - a._ts;
    // Si coinciden al milisegundo, mostrar el depósito primero
    if (a.type !== b.type) return a.type === "deposit" ? -1 : 1;
    return Number(b.id) - Number(a.id);
  });

  return combined;
}

export function groupRecordsForSections(items = []) {
  const sections = [];
  const sectionMap = new Map();
  let lastMonthLabel = null;

  for (const item of items) {
    const dt = new Date(item.created_at);
    if (Number.isNaN(dt.getTime())) continue;

    const monthLabel = formatMonth(dt);
    const dayLabel = formatDay(dt);
    const key = `${monthLabel}__${dayLabel}`;

    let section = sectionMap.get(key);
    if (!section) {
      section = {
        key,
        title: dayLabel,
        monthLabel,
        showMonthHeader: monthLabel !== lastMonthLabel,
        data: [],
      };
      lastMonthLabel = monthLabel;
      sectionMap.set(key, section);
      sections.push(section);
    }

    section.data.push({ ...item, _dt: dt });
  }

  return sections;
}
