import {
  filterFields,
  filterGroups,
  type FilterField,
} from "./filter-values.ts";

const fields = Object.keys(filterFields).filter((key): key is FilterField =>
  Object.hasOwn(filterFields, key),
);

function fold(text: string) {
  return text
    .trim()
    .replace(/\s+/gu, " ")
    .toLocaleLowerCase("vi")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replaceAll("đ", "d");
}

export function matchingFields(query: string) {
  const search = fold(query);
  return fields.filter((field) => {
    const { label, group } = filterFields[field];
    return (
      fold(label).includes(search) || fold(filterGroups[group]).includes(search)
    );
  });
}
