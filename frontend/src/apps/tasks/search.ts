import type { Task } from "./types";

function fold(value: string) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function matchesTaskSearch(task: Task, query: string) {
  if (!query) return true;
  const search = fold(query);
  return [task.title, task.description].some((value) =>
    fold(value).includes(search),
  );
}
