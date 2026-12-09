import { useState } from 'react';
import dummy from '../../assets/size/black-dummy.png';

export const GUIDE_CHART = {
  sizes: ['XS', 'S', 'M', 'L', 'XL'],
  rows: [
    { id: 'chest', label: 'Chest', values: ['36', '38', '40', '42', '44'] },
    { id: 'shoulder', label: 'Shoulder', values: ['16', '16.5', '17.5', '18.5', '19.5'] },
    { id: 'waist', label: 'Waist', values: ['30', '32', '34', '36', '38'] },
    { id: 'hip', label: 'Hip', values: ['36', '38', '40', '42', '44'] },
    { id: 'pantLength', label: 'Pant length', values: ['38', '39', '40', '41', '42'] },
  ],
};

const MARKS = [
  { id: 'shoulder', top: '22%', left: '38%', width: '24%', height: 0, tag: { top: '22%', left: '66%' } },
  { id: 'chest', top: '31%', left: '36%', width: '28%', height: 0, tag: { top: '31%', left: '66%' } },
  { id: 'waist', top: '41%', left: '39%', width: '22%', height: 0, tag: { top: '41%', left: '66%' } },
  { id: 'hip', top: '47%', left: '37%', width: '26%', height: 0, tag: { top: '47%', left: '66%' } },
  { id: 'pantLength', top: '47%', left: '43%', width: 0, height: '41%', tag: { top: '66%', left: '6%' } },
];

const HOW = [
  { id: 'chest', label: 'Chest', text: 'Around the fullest part of the chest, tape level under the arms.' },
  { id: 'shoulder', label: 'Shoulder', text: 'From one shoulder tip to the other, across the back.' },
  { id: 'waist', label: 'Waist', text: 'Around the natural waist, above the navel, tape snug not tight.' },
  { id: 'hip', label: 'Hip', text: 'Around the fullest part of the seat.' },
  { id: 'pantLength', label: 'Pant length', text: 'From the waistband down the outside of the leg to the hem.' },
];

function sameMeasure(a, b) {
  const key = (value) => String(value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  return key(a) === key(b);
}

function cell(chart, id, sizeIndex) {
  const row = chart.rows.find((item) => sameMeasure(item.id, id));
  const value = row?.values?.[sizeIndex];
  return value ? `${value}"` : '—';
}

function FitDummy({ chart, sizeIndex, active }) {
  const size = chart.sizes[sizeIndex] || '';
  return (
    <div className="relative mx-auto w-full max-w-[420px]" role="img" aria-label={`Male fit figure for size ${size}`}>
      <img src={dummy} alt="" className="block h-auto w-full" />
      {MARKS.map((mark) => (
        <span key={mark.id}>
          <span
            aria-hidden
            className={`pointer-events-none absolute border-[#F5F2EC] shadow-[0_0_0_1px_rgba(20,20,20,0.35)] ${mark.height === 0 ? 'border-t' : 'border-l'} ${
              sameMeasure(active, mark.id) ? 'border-[2.5px]' : 'border'
            }`}
            style={{ top: mark.top, left: mark.left, width: mark.width, height: mark.height }}
          />
          <span
            className="pointer-events-none absolute -translate-y-1/2 whitespace-nowrap bg-[#F5F2EC]/95 px-1.5 py-0.5 text-[11px] leading-tight tracking-wide text-[#141414]"
            style={mark.tag}
          >
            {chart.rows.find((row) => sameMeasure(row.id, mark.id))?.label || mark.id}
            <span className={`mt-0.5 block text-sm font-semibold ${sameMeasure(active, mark.id) ? 'text-[#103020]' : 'text-[#141414]'}`}>
              {cell(chart, mark.id, sizeIndex)}
            </span>
          </span>
        </span>
      ))}
    </div>
  );
}

export function SizeChartView({ chart = GUIDE_CHART, note }) {
  const sizes = chart?.sizes?.length ? chart.sizes : GUIDE_CHART.sizes;
  const rows = chart?.rows?.length ? chart.rows : GUIDE_CHART.rows;
  const data = { sizes, rows };
  const [sizeIndex, setSizeIndex] = useState(() => Math.min(2, Math.max(sizes.length - 1, 0)));
  const [active, setActive] = useState('chest');

  return (
    <div className="mt-8">
      <p className="font-semibold ">DON&apos;T GUESS YOUR SIZE.</p>
      <p className="mt-3 max-w-xl text-sm leading-relaxed text-[var(--color-text-muted)] font-normal">
        Garment measurements in inches. The marks on the figure show where to take each one. Select a size, then tap or hover a measurement to light it up.
      </p>
      {note ? <p className="mt-3 text-sm font-normal text-[var(--color-text-muted)]">{note}</p> : null}

      <div className="mt-8 flex flex-wrap gap-2" role="tablist" aria-label="Size">
        {sizes.map((size, index) => (
          <button
            key={size}
            type="button"
            role="tab"
            aria-selected={index === sizeIndex}
            onClick={() => setSizeIndex(index)}
            className={`min-h-11 min-w-14 border px-4 text-sm font-semibold tracking-wide ${
              index === sizeIndex
                ? 'border-[var(--color-brand)] bg-[var(--color-brand)] text-white'
                : 'border-[var(--color-border)] hover:border-[var(--color-brand)]'
            }`}
          >
            {size}
          </button>
        ))}
      </div>

      <div className="mt-8 grid items-start gap-10 lg:grid-cols-[minmax(280px,420px)_1fr] md:grid-cols-1">
        <div>
          <FitDummy chart={data} sizeIndex={sizeIndex} active={active} />
          <p className="mt-6 text-sm font-semibold text-[#141414] max-w-xl">
            How to measure
          </p>
          <ul className="mt-3 space-y-3 text-sm">
            {HOW.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => setActive(item.id)}
                  className={`text-left ${sameMeasure(active, item.id) ? 'text-[var(--color-text)]' : 'text-[var(--color-text-muted)]'}`}
                >
                  <span className="font-semibold">{item.label}. </span>
                  {item.text}
                </button>
              </li>
            ))}
          </ul>
        </div>
        <div>
        <div className="border border-[var(--color-border)] md:hidden">
          <p className="border-b border-[var(--color-border)] px-4 py-3 text-xs font-semibold uppercase tracking-[var(--tracking-caps)]">
            {sizes[sizeIndex]} · inches
          </p>
          {rows.map((row) => (
            <button
              key={row.id || row.label}
              type="button"
              onClick={() => setActive(row.id)}
              className={`plain-hover flex w-full items-center justify-between gap-4 border-b border-[var(--color-border)] px-4 py-3 text-left text-sm last:border-b-0 ${
                sameMeasure(active, row.id) ? 'bg-[var(--color-bg-muted)]' : ''
              }`}
            >
              <span className="font-medium">{row.label}</span>
              <span className="tabular-nums">{row.values?.[sizeIndex] || '—'}</span>
            </button>
          ))}
        </div>
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[32rem] border-collapse text-sm">
            <caption className="sr-only">Measurements in inches</caption>
            <thead>
              <tr className="border-b border-[var(--color-border-strong)] text-left">
                <th className="py-3 pr-4 text-xs font-semibold uppercase tracking-[var(--tracking-caps)]">Measurements (inch)</th>
                {sizes.map((size, index) => (
                  <th key={size} className={`px-2 py-3 text-center ${index === sizeIndex ? 'text-[var(--color-brand)]' : ''}`}>
                    {size}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.id || row.label}
                  onMouseEnter={() => setActive(row.id)}
                  className={`border-b border-[var(--color-border)] ${sameMeasure(active, row.id) ? 'bg-[var(--color-bg-muted)]' : ''}`}
                >
                  <th scope="row" className="py-3 pr-4 text-left font-medium">
                    {row.label}
                  </th>
                  {sizes.map((size, index) => (
                    <td key={size} className={`px-2 py-3 text-center tabular-nums ${index === sizeIndex ? 'font-semibold text-[var(--color-brand)]' : 'text-[var(--color-text-muted)]'}`}>
                      {row.values?.[index] || '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </div>
      </div>
    </div>
  );
}

export function SizeGuide() {
  return <SizeChartView chart={GUIDE_CHART} />;
}
