import { Icon } from '../ui/Icon';

const LEAF = '#15803D';
const WATER = '#0369A1';

/** Example reading shown to every visitor; the product does not stream live sensor data to the page. */
const AIR: Array<[string, string, string]> = [['PM2.5', '12', 'µg/m³'], ['CO₂', '620', 'ppm'], ['Humidity', '55', '%'], ['Temp', '26', '°C']];
const WATER_TILES: Array<[string, string, string]> = [['TDS', '85', 'ppm'], ['pH', '7.2', ''], ['Hardness', 'Low', '']];

function Tile({ label, value, unit }: { label: string; value: string; unit: string }) {
  return (
    <div className="rounded-xl bg-white p-2.5">
      <div className="text-[11.5px] text-ink-600">{label}</div>
      <div className="text-[16px] font-extrabold text-ink-900">{value}{unit ? <span className="text-[11px] font-semibold text-ink-600 ml-0.5">{unit}</span> : null}</div>
    </div>
  );
}

/** Organic page "Home health monitor" example card. */
export function HomeMonitorCard() {
  return (
    <div className="rounded-3xl bg-white border border-ink-200 shadow-[0_14px_40px_-12px_rgba(20,83,45,.35)] p-6">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="relative flex w-2.5 h-2.5"><span className="absolute inline-flex w-full h-full rounded-full bg-emerald-400 opacity-70 pulse-ring"></span><span className="relative inline-flex w-2.5 h-2.5 rounded-full bg-emerald-500"></span></span>
          <span className="text-[15px] font-extrabold text-ink-900">Home health monitor</span>
        </div>
        <span className="text-[11.5px] font-bold text-ink-600 bg-ink-100 rounded-full px-2.5 py-1 whitespace-nowrap">Sample reading</span>
      </div>

      <div className="mt-5 rounded-2xl p-4" style={{ background: '#F0FDF4' }}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2"><Icon name="wind" size={18} color={LEAF} /><span className="text-[14px] font-bold text-ink-900">Indoor air</span></div>
          <span className="text-[13px] font-extrabold" style={{ color: LEAF }}>Good · AQI 42</span>
        </div>
        <div className="mt-3 h-2 rounded-full overflow-hidden flex" aria-hidden="true">
          <div className="h-full bg-emerald-500 w-1/5"></div><div className="h-full bg-lime-400 w-1/5"></div><div className="h-full bg-amber-400 w-1/5"></div><div className="h-full bg-orange-500 w-1/5"></div><div className="h-full bg-rose-600 w-1/5"></div>
        </div>
        <div className="relative h-0" aria-hidden="true"><span className="absolute -top-3.5 w-1 h-5 rounded bg-ink-900" style={{ left: '17%' }}></span></div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-4">
          {AIR.map(([l, v, u]) => <Tile key={l} label={l} value={v} unit={u} />)}
        </div>
      </div>

      <div className="mt-3 rounded-2xl p-4 bg-sky-50">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2"><Icon name="droplet" size={18} color={WATER} /><span className="text-[14px] font-bold text-ink-900">Drinking water</span></div>
          <span className="text-[13px] font-extrabold" style={{ color: WATER }}>Safe to drink</span>
        </div>
        <div className="grid grid-cols-3 gap-2 mt-3">
          {WATER_TILES.map(([l, v, u]) => <Tile key={l} label={l} value={v} unit={u} />)}
        </div>
      </div>

      <div className="mt-4 flex items-start gap-2 text-[12.5px] text-ink-700"><Icon name="bell" size={14} color={LEAF} className="mt-0.5 shrink-0" />You get an alert on your phone if any reading goes out of the healthy range.</div>
    </div>
  );
}
