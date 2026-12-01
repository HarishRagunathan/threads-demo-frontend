import React, { useState, useEffect } from "react";
import { Empty } from "./Empty.jsx";
import { Button } from "./Button.jsx";

export function Table({ columns, rows, onRow, adjustable = false }) {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(12);
  useEffect(() => setPage(1), [rows.length]);
  if (!rows.length) return <Empty />;
  const pages = Math.ceil(rows.length / pageSize);
  return (
    <>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              {columns.map((c) => (
                <th key={c.key}>{c.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows
              .slice((page - 1) * pageSize, page * pageSize)
              .map((row, i) => (
                <tr
                  key={row.id ?? i}
                  className={onRow ? "clickable" : ""}
                  onClick={() => onRow?.(row)}
                >
                  {columns.map((c) => (
                    <td key={c.key}>
                      {c.render ? c.render(row) : (row[c.key] ?? "—")}
                    </td>
                  ))}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <div className="pagination">
        <span>
          {rows.length} records · Page {page} of {pages}
        </span>
        <div>
          {adjustable && (
            <>
              <select
                aria-label="Rows per page"
                value={pageSize}
                onChange={(e) => {
                  setPageSize(Number(e.target.value));
                  setPage(1);
                }}
              >
                {[5, 10, 12, 25, 50].map((n) => (
                  <option key={n}>{n}</option>
                ))}
              </select>
              <select
                aria-label="Page number"
                value={page}
                onChange={(e) => setPage(Number(e.target.value))}
              >
                {Array.from({ length: pages }, (_, i) => (
                  <option key={i} value={i + 1}>
                    {i + 1}
                  </option>
                ))}
              </select>
            </>
          )}
          <Button
            variant="ghost"
            disabled={page === 1}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </Button>
          <Button
            variant="ghost"
            disabled={page === pages}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </div>
      </div>
    </>
  );
}
