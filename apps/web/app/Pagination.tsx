"use client";
import Picker from "./Picker";
import { useState, type ReactNode } from "react";
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from "lucide-react";

export function Pagination({
  count,
  index,
  size,
  move,
  resize,
}: {
  count: number;
  index: number;
  size: number;
  move: (index: number) => void;
  resize?: (size: number) => void;
}) {
  const last = Math.ceil(count / size) - 1;
  if (count <= 10 && last <= 0) return null;
  return (
    <div className="paging" role="group" aria-label="Pagination">
      <span aria-live="polite">
        {index * size + 1}–{Math.min(count, (index + 1) * size)} of {count}
      </span>
      {resize && (
        <label>
          Rows{" "}
          <Picker name="Rows per page" value={String(size)}
            onChange={v=>resize(Number(v))}
            options={["10","25","50"].map(value=>({value,label:value}))}/>
        </label>
      )}
      <div>
        <button
          type="button"
          aria-label="First page"
          disabled={!index}
          onClick={() => move(0)}
        >
          <ChevronsLeft />
        </button>
        <button
          type="button"
          aria-label="Previous page"
          disabled={!index}
          onClick={() => move(index - 1)}
        >
          <ChevronLeft />
        </button>
        <b>
          {index + 1} / {last + 1}
        </b>
        <button
          type="button"
          aria-label="Next page"
          disabled={index >= last}
          onClick={() => move(index + 1)}
        >
          <ChevronRight />
        </button>
        <button
          type="button"
          aria-label="Last page"
          disabled={index >= last}
          onClick={() => move(last)}
        >
          <ChevronsRight />
        </button>
      </div>
    </div>
  );
}
export function Paged<T>({
  items,
  children,
  compact = false,
}: {
  items: T[];
  children: (chunk: T[]) => ReactNode;
  compact?: boolean;
}) {
  const [page, move] = useState(0),
    [size, resize] = useState(compact ? 6 : 10);
  const index = Math.max(0, Math.min(page, Math.ceil(items.length / size) - 1));
  return (
    <>
      {children(items.slice(index * size, (index + 1) * size))}
      <Pagination
        count={items.length}
        index={index}
        size={size}
        move={move}
        resize={
          compact
            ? undefined
            : (n) => {
                resize(n);
                move(0);
              }
        }
      />
    </>
  );
}
