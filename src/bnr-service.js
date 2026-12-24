/**
 * bnr-service.js
 * Preluare, parsare și calcul indicatori pentru cursurile EUR, USD și GBP
 * pe 10 zile bancare oficiale de la BNR.
 */

// Rezerva pentru când nici BNR, nici proxy-ul nu răspund: 10 zile bancare, copiate din
// https://curs.bnr.ro/nbrfxrates10days.xml pe 24 decembrie 2026.
const FALLBACK_CUBES = [
  { date: '2026-12-11', EUR: 5.3496, USD: 4.9396, GBP: 6.3998 },
  { date: '2026-12-14', EUR: 5.3487, USD: 4.9698, GBP: 6.4075 },
  { date: '2026-12-15', EUR: 5.3452, USD: 4.9751, GBP: 6.3880 },
  { date: '2026-12-16', EUR: 5.3459, USD: 4.9913, GBP: 6.3699 },
  { date: '2026-12-17', EUR: 5.3496, USD: 4.9971, GBP: 6.3895 },
  { date: '2026-12-18', EUR: 5.3491, USD: 4.9910, GBP: 6.3866 },
  { date: '2026-12-21', EUR: 5.3493, USD: 4.9975, GBP: 6.3907 },
  { date: '2026-12-22', EUR: 5.3492, USD: 4.9988, GBP: 6.3867 },
  { date: '2026-12-23', EUR: 5.3493, USD: 5.0073, GBP: 6.3903 },
  { date: '2026-12-24', EUR: 5.3490, USD: 5.0061, GBP: 6.3934 },
];

export const SUPPORTED_CURRENCIES = ['EUR', 'USD', 'GBP'];

/**
 * Formatează o dată din ISO (YYYY-MM-DD) în format prietenos românesc (ex. 18 septembrie 2026)
 */
export function formatDateRo(isoString, includeYear = true) {
  if (!isoString) return '';
  const [year, month, day] = isoString.split('-');
  const monthsRo = [
    'ianuarie', 'februarie', 'martie', 'aprilie', 'mai', 'iunie',
    'iulie', 'august', 'septembrie', 'octombrie', 'noiembrie', 'decembrie'
  ];
  const mIndex = parseInt(month, 10) - 1;
  const monthName = monthsRo[mIndex] || month;
  return includeYear ? `${parseInt(day, 10)} ${monthName} ${year}` : `${parseInt(day, 10)} ${monthName}`;
}

/**
 * Parsează conținutul XML provenit din fluxul BNR și extrage EUR, USD și GBP
 */
function parseBnrXml(xmlString) {
  const cubesMap = new Map();

  try {
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(xmlString, 'text/xml');

    const cubes = xmlDoc.getElementsByTagName('Cube');
    for (let i = 0; i < cubes.length; i++) {
      const cube = cubes[i];
      const date = cube.getAttribute('date');
      if (!date) continue;

      if (!cubesMap.has(date)) {
        cubesMap.set(date, { date });
      }
      const entry = cubesMap.get(date);

      const rates = cube.getElementsByTagName('Rate');
      for (let j = 0; j < rates.length; j++) {
        const rateElem = rates[j];
        const curr = rateElem.getAttribute('currency');
        if (SUPPORTED_CURRENCIES.includes(curr)) {
          const val = parseFloat(rateElem.textContent.trim());
          if (!isNaN(val)) {
            entry[curr] = val;
          }
        }
      }
    }
  } catch (e) {
    console.warn('Eroare DOMParser la parsare XML, folosim fallback regex:', e);
  }

  if (cubesMap.size === 0) {
    const cubeRegex = /<Cube\s+date="([^"]+)">([\s\S]*?)<\/Cube>/gi;
    let match;
    while ((match = cubeRegex.exec(xmlString)) !== null) {
      const date = match[1];
      const content = match[2];
      const entry = { date };

      SUPPORTED_CURRENCIES.forEach((curr) => {
        const reg = new RegExp(`<Rate\\s+currency="${curr}"[^>]*>([\\d.]+)<\\/Rate>`, 'i');
        const m = reg.exec(content);
        if (m) {
          const val = parseFloat(m[1]);
          if (!isNaN(val)) entry[curr] = val;
        }
      });

      if (entry.EUR || entry.USD || entry.GBP) {
        cubesMap.set(date, entry);
      }
    }
  }

  if (cubesMap.size === 0) {
    throw new Error('Nu s-au putut extrage datele valutare din XML-ul BNR');
  }

  const series = Array.from(cubesMap.values());
  series.sort((a, b) => new Date(a.date) - new Date(b.date));
  return series;
}

/**
 * Preluare date și calcul statistici pentru fiecare valută suportată
 */
export async function getExchangeRateData() {
  let rawSeries = null;
  let isFallback = false;

  try {
    const res = await fetch('/api/curs', {
      headers: { Accept: 'application/xml, text/xml' },
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      throw new Error(`HTTP ${res.status} la /api/curs`);
    }

    const xmlText = await res.text();
    rawSeries = parseBnrXml(xmlText);
  } catch (err) {
    console.warn('Nu s-au putut prelua datele live BNR. Se utilizează datele de rezervă oficiale:', err);
    rawSeries = [...FALLBACK_CUBES];
    isFallback = true;
  }

  const n = rawSeries.length;
  const currentEntry = rawSeries[n - 1];
  const startEntry = rawSeries[0];
  const prevEntry = n > 1 ? rawSeries[n - 2] : startEntry;

  const currencies = {};

  SUPPORTED_CURRENCIES.forEach((curr) => {
    const history = rawSeries
      .filter((item) => typeof item[curr] === 'number')
      .map((item) => ({
        date: item.date,
        rate: item[curr],
        labelRo: formatDateRo(item.date, false),
      }));

    const curRate = currentEntry[curr] || history[history.length - 1]?.rate || 0;
    const startRate = startEntry[curr] || history[0]?.rate || curRate;
    const prevRate = prevEntry[curr] || history[Math.max(0, history.length - 2)]?.rate || startRate;

    const delta10Days = curRate - startRate;
    const percentChange10Days = startRate > 0 ? (delta10Days / startRate) * 100 : 0;
    const delta1Day = curRate - prevRate;
    const percentChange1Day = prevRate > 0 ? (delta1Day / prevRate) * 100 : 0;

    currencies[curr] = {
      currentRate: curRate,
      startRate,
      previousRate: prevRate,
      delta10Days,
      percentChange10Days,
      delta1Day,
      percentChange1Day,
      history,
    };
  });

  return {
    isFallback,
    currentDate: currentEntry.date,
    currentDateFormatted: formatDateRo(currentEntry.date),
    startDate: startEntry.date,
    startDateFormatted: formatDateRo(startEntry.date),
    currencies,
  };
}
