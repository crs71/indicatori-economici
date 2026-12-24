import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { cuCache } from '../functions/_cache.js';

const URL_CURS = 'https://exemplu.ro/api/curs';
const areDate = (text) => text.includes('<Cube');

/** Cache API minimal, în memorie. */
function cacheFals() {
  const map = new Map();
  return {
    map,
    match: async (req) => map.get(req.url)?.clone(),
    put: async (req, res) => void map.set(req.url, res),
  };
}

describe('cuCache', () => {
  let cache;
  const cere = (aduce) => cuCache({ request: new Request(URL_CURS) }, 60, 'application/xml', aduce, areDate);
  const expiraCopiaProaspata = () => {
    for (const cheie of cache.map.keys()) if (cheie.includes('proaspat')) cache.map.delete(cheie);
  };

  beforeEach(() => {
    cache = cacheFals();
    vi.stubGlobal('caches', { default: cache });
  });
  afterEach(() => vi.unstubAllGlobals());

  it('servește a doua oară din cache, fără drum la sursă', async () => {
    let cereri = 0;
    const aduce = async () => { cereri++; return new Response('<Cube/>'); };
    expect((await cere(aduce)).headers.get('X-Sursa')).toBe('live');
    expect((await cere(aduce)).headers.get('X-Sursa')).toBe('cache');
    expect(cereri).toBe(1);
  });

  it('un răspuns 200 fără date nu înlocuiește rezerva bună', async () => {
    await cere(async () => new Response('<Cube/>'));
    expiraCopiaProaspata();
    const raspuns = await cere(async () => new Response('<html>Mentenanță</html>'));
    expect(raspuns.headers.get('X-Sursa')).toBe('rezerva');
    expect(await raspuns.text()).toBe('<Cube/>');
  });

  it('folosește rezerva când sursa cade și 502 când nu există rezervă', async () => {
    const cade = async () => { throw new Error('timeout'); };
    expect((await cere(cade)).status).toBe(502);
    await cere(async () => new Response('<Cube/>'));
    expiraCopiaProaspata();
    expect((await cere(cade)).headers.get('X-Sursa')).toBe('rezerva');
  });

  it('dă sursei un semnal de oprire, ca o conexiune blocată să nu țină pagina', async () => {
    let semnal;
    await cere(async (signal) => { semnal = signal; return new Response('<Cube/>'); });
    expect(typeof semnal.aborted).toBe('boolean');
  });
});
