const EMPTY_ROW = () => ({ id: `m${Date.now()}`, label: '', values: [] });

export const blankSizeChart = () => ({
  sizes: ['XS', 'S', 'M', 'L', 'XL'],
  rows: [
    { id: 'chest', label: 'Chest', values: ['', '', '', '', ''] },
    { id: 'shoulder', label: 'Shoulder', values: ['', '', '', '', ''] },
    { id: 'waist', label: 'Waist', values: ['', '', '', '', ''] },
    { id: 'hip', label: 'Hip', values: ['', '', '', '', ''] },
    { id: 'pantLength', label: 'Pant length', values: ['', '', '', '', ''] },
  ],
});

export function hasChart(chart) {
  return Boolean(chart?.sizes?.length && chart?.rows?.some((row) => row.label));
}

function align(chart) {
  const sizes = chart?.sizes?.length ? chart.sizes : blankSizeChart().sizes;
  const source = chart?.rows?.length ? chart.rows : blankSizeChart().rows;
  return {
    sizes,
    rows: source.map((row) => ({
      id: row.id || row.label,
      label: row.label || '',
      values: sizes.map((_, index) => row.values?.[index] || ''),
    })),
  };
}

export function SizeChartFields({ value, onChange }) {
  const chart = align(value);
  const set = (next) => onChange(align(next));

  const setSize = (index, name) => {
    const sizes = chart.sizes.map((size, i) => (i === index ? name : size));
    set({ ...chart, sizes });
  };
  const setCell = (rowIndex, colIndex, cell) => {
    const rows = chart.rows.map((row, i) =>
      i === rowIndex ? { ...row, values: row.values.map((value, c) => (c === colIndex ? cell : value)) } : row,
    );
    set({ ...chart, rows });
  };
  const setLabel = (rowIndex, label) => {
    const rows = chart.rows.map((row, i) => (i === rowIndex ? { ...row, label } : row));
    set({ ...chart, rows });
  };

  return (
    <div className="admin-stack">
      <p className="admin-muted" style={{ marginTop: 0 }}>
        Inches. Add the sizes this piece is cut in, then fill each measurement. Chest, shoulder, waist, hip and pant length are marked on the fit figure.
      </p>
      <div style={{ overflowX: 'auto' }}>
        <table className="admin-table">
          <thead>
            <tr>
              <th>Measurement</th>
              {chart.sizes.map((size, index) => (
                <th key={`size-${index}`}>
                  <input aria-label={`Size ${index + 1}`} value={size} onChange={(e) => setSize(index, e.target.value)} style={{ width: '4.5rem' }} />
                </th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {chart.rows.map((row, rowIndex) => (
              <tr key={row.id || rowIndex}>
                <td>
                  <input aria-label="Measurement name" value={row.label} onChange={(e) => setLabel(rowIndex, e.target.value)} />
                </td>
                {chart.sizes.map((size, colIndex) => (
                  <td key={`${row.id}-${size}-${colIndex}`}>
                    <input
                      aria-label={`${row.label || 'Measurement'} ${size || colIndex + 1}`}
                      value={row.values[colIndex] || ''}
                      onChange={(e) => setCell(rowIndex, colIndex, e.target.value)}
                      style={{ width: '4.5rem' }}
                    />
                  </td>
                ))}
                <td>
                  <button
                    type="button"
                    className="admin-btn admin-btn-sm"
                    onClick={() => set({ ...chart, rows: chart.rows.filter((_, i) => i !== rowIndex) })}
                  >
                    Remove
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="admin-row">
        <button
          type="button"
          className="admin-btn"
          onClick={() => set({ ...chart, sizes: [...chart.sizes, ''], rows: chart.rows.map((row) => ({ ...row, values: [...row.values, ''] })) })}
        >
          Add size
        </button>
        {chart.sizes.length > 1 ? (
          <button
            type="button"
            className="admin-btn"
            onClick={() =>
              set({
                sizes: chart.sizes.slice(0, -1),
                rows: chart.rows.map((row) => ({ ...row, values: row.values.slice(0, -1) })),
              })
            }
          >
            Remove last size
          </button>
        ) : null}
        <button type="button" className="admin-btn" onClick={() => set({ ...chart, rows: [...chart.rows, { ...EMPTY_ROW(), values: chart.sizes.map(() => '') }] })}>
          Add measurement
        </button>
      </div>
    </div>
  );
}
