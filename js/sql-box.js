// A small reward for curious visitors: run SQL on a tiny made-up table.
// SQLite (sql.js) is downloaded only when the first query runs.

const SETUP = `
CREATE TABLE orders (
  order_id INTEGER, order_date TEXT, region TEXT, product TEXT,
  quantity INTEGER, unit_price REAL, status TEXT
);
INSERT INTO orders VALUES
  (1001, '2025-01-06', 'East',  'Office chair',  4, 240.0, 'shipped'),
  (1002, '2025-01-09', 'West',  'Desk lamp',     2, 62.0, 'shipped'),
  (1003, '2025-01-15', 'East',  'Monitor arm',   1, 91.0, 'shipped'),
  (1004, '2025-01-22', 'South', 'Office chair',  3, 240.0, 'returned'),
  (1005, '2025-02-03', 'West',  'Monitor arm',   2, 91.0, 'shipped'),
  (1006, '2025-02-11', 'East',  'Desk lamp',     5, 62.0, 'shipped'),
  (1006, '2025-02-11', 'East',  'Desk lamp',     5, 62.0, 'shipped'),
  (1007, '2025-02-19', 'South', 'Office chair',  6, 240.0, 'shipped'),
  (1008, '2025-03-02', NULL,    'Monitor arm',   1, 91.0, 'pending'),
  (1009, '2025-03-10', 'West',  'Office chair',  7, 240.0, 'shipped'),
  (1010, '2025-03-18', 'East',  'Monitor arm',   3, 91.0, 'shipped'),
  (1011, '2025-03-27', 'South', 'Desk lamp',     4, 62.0, 'shipped');
`;

const SAMPLES = [
  {
    label: 'Revenue by region',
    sql: `SELECT region,
       COUNT(*) AS orders,
       SUM(quantity * unit_price) AS revenue
FROM orders
WHERE status = 'shipped'
GROUP BY region
ORDER BY revenue DESC;`,
  },
  {
    label: 'Running total (window)',
    sql: `SELECT order_date,
       quantity * unit_price AS amount,
       SUM(quantity * unit_price) OVER (ORDER BY order_date, order_id) AS running_total
FROM orders
WHERE status = 'shipped'
ORDER BY order_date;`,
  },
  {
    label: 'Top product per month (CTE)',
    sql: `WITH monthly AS (
  SELECT substr(order_date, 1, 7) AS month,
         product,
         SUM(quantity * unit_price) AS revenue
  FROM orders
  WHERE status = 'shipped'
  GROUP BY month, product
), ranked AS (
  SELECT *, RANK() OVER (PARTITION BY month ORDER BY revenue DESC) AS place
  FROM monthly
)
SELECT month, product, revenue
FROM ranked
WHERE place = 1;`,
  },
  {
    label: 'Data quality check',
    sql: `-- Duplicate keys and missing values, before they reach a report
SELECT 'duplicate order_id' AS issue, order_id, COUNT(*) AS found
FROM orders
GROUP BY order_id
HAVING COUNT(*) > 1
UNION ALL
SELECT 'missing region', order_id, 1
FROM orders
WHERE region IS NULL;`,
  },
];

let sqlReady = null;
function loadSql() {
  if (!sqlReady) {
    sqlReady = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'vendor/sqljs/sql-wasm.js';
      script.onload = () => window.initSqlJs({ locateFile: (file) => `vendor/sqljs/${file}` }).then(resolve, reject);
      script.onerror = () => reject(new Error('The SQL engine could not be downloaded.'));
      document.head.append(script);
    }).then((SQL) => {
      const db = new SQL.Database();
      db.run(SETUP);
      return db;
    });
    sqlReady.catch(() => { sqlReady = null; });
  }
  return sqlReady;
}

export function startSqlBox() {
  const box = document.getElementById('sqlBox');
  if (!box) return;

  box.innerHTML = `
    <h3 id="sqlTitle">Try a query</h3>
    <p class="sql__hint">A tiny made-up <code>orders</code> table, running in your browser with SQLite. Pick a sample or write your own.</p>
    <div class="sql__samples" role="group" aria-label="Sample queries"></div>
    <label class="visually-hidden" for="sqlInput">SQL query</label>
    <textarea id="sqlInput" spellcheck="false" autocapitalize="off" autocomplete="off" rows="6"></textarea>
    <div class="sql__bar">
      <button type="button" class="btn btn--primary btn--small" id="sqlRun">Run query</button>
      <span class="sql__status" id="sqlStatus" role="status"></span>
    </div>
    <div class="sql__result" id="sqlResult" role="region" aria-labelledby="sqlTitle" tabindex="0" hidden></div>`;

  const input = box.querySelector('#sqlInput');
  const status = box.querySelector('#sqlStatus');
  const result = box.querySelector('#sqlResult');
  const run = box.querySelector('#sqlRun');
  const samples = box.querySelector('.sql__samples');

  SAMPLES.forEach((sample, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = sample.label;
    button.setAttribute('aria-pressed', String(i === 0));
    button.addEventListener('click', () => {
      input.value = sample.sql;
      samples.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
      execute();
    });
    samples.append(button);
  });
  input.value = SAMPLES[0].sql;

  const format = (value) => {
    if (value === null) return 'NULL';
    if (typeof value === 'number' && !Number.isInteger(value)) return value.toFixed(2);
    return String(value);
  };

  async function execute() {
    const sql = input.value.trim();
    if (!sql) return;
    status.classList.remove('is-error');
    status.textContent = 'Running...';
    run.disabled = true;
    try {
      const db = await loadSql();
      const started = performance.now();
      const sets = db.exec(sql);
      const ms = Math.max(1, Math.round(performance.now() - started));
      const last = sets[sets.length - 1];
      if (!last) {
        result.hidden = true;
        status.textContent = `Done in ${ms} ms. The statement returned no rows.`;
      } else {
        const table = document.createElement('table');
        const head = table.createTHead().insertRow();
        last.columns.forEach((name) => { const th = document.createElement('th'); th.scope = 'col'; th.textContent = name; head.append(th); });
        const body = table.createTBody();
        last.values.slice(0, 200).forEach((row) => {
          const tr = body.insertRow();
          row.forEach((value) => { tr.insertCell().textContent = format(value); });
        });
        result.replaceChildren(table);
        result.hidden = false;
        const n = last.values.length;
        status.textContent = `${n} row${n === 1 ? '' : 's'} in ${ms} ms.`;
      }
    } catch (error) {
      result.hidden = true;
      status.classList.add('is-error');
      status.textContent = `SQLite says: ${error.message}`;
    } finally {
      run.disabled = false;
    }
  }

  run.addEventListener('click', execute);
  input.addEventListener('keydown', (event) => {
    if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') { event.preventDefault(); execute(); }
  });

  box.hidden = false;
}
