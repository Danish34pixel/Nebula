// Search of the whole Meditrap catalogue (every supplier, not just one's own stock).
// The website and the app each keep an identical copy of this file.
export const MIN_QUERY = 2;
const MEDICINE_LIMIT = 500;

const clean = (value) => String(value ?? "").trim();
const lower = (value) => clean(value).toLowerCase();
const idOf = (value) => String(value?._id || value?.id || value || "");

async function loadAll(getJson, path) {
  const rows = [];
  for (let page = 1; ; page++) {
    const result = await getJson(`${path}?limit=1000&page=${page}`);
    rows.push(...(result?.data || []));
    if (!(page < result?.totalPages)) return rows;
  }
}

// Approved suppliers and active companies, with the links between them.
export async function loadDirectory(getJson) {
  const [stockists, allCompanies] = await Promise.all([
    loadAll(getJson, "/api/stockist"),
    loadAll(getJson, "/api/company"),
  ]);
  const suppliers = new Map(
    stockists.map((s) => [
      idOf(s),
      {
        _id: idOf(s),
        name: clean(s.name) || clean(s.contactPerson) || "Supplier",
        phone: clean(s.phone),
        city: [s.address?.city, s.address?.state].map(clean).filter(Boolean).join(", "),
      },
    ]),
  );
  const companies = new Map();
  for (const c of allCompanies) {
    if (c.active === false || !clean(c.name)) continue;
    companies.set(idOf(c), { name: clean(c.name), supplierIds: new Set((c.stockists || []).map(idOf)) });
  }
  // The link can be stored on either side.
  for (const s of stockists) {
    for (const ref of s.companies || []) companies.get(idOf(ref))?.supplierIds.add(idOf(s));
  }
  return { suppliers, companies: [...companies.values()] };
}

// Returns { suppliers: [{ ...supplier, matches }], unlisted, tooMany }.
// `unlisted` holds names that exist but that no approved supplier carries.
export async function searchMarket({ directory, type, query, getJson }) {
  const target = lower(query);
  const empty = { suppliers: [], unlisted: [], tooMany: false };
  if (target.length < MIN_QUERY) return empty;

  const byName = (a, b) =>
    lower(b).startsWith(target) - lower(a).startsWith(target) || a.localeCompare(b);

  if (type === "supplier") {
    const suppliers = [...directory.suppliers.values()]
      .filter((s) => lower(s.name).includes(target))
      .sort((a, b) => byName(a.name, b.name))
      .map((s) => ({ ...s, matches: [] }));
    return { ...empty, suppliers };
  }

  let items;
  let tooMany = false;
  if (type === "company") {
    items = directory.companies
      .filter((c) => lower(c.name).includes(target))
      .map((c) => ({ label: c.name, supplierIds: [...c.supplierIds] }));
  } else {
    const result = await getJson(
      `/api/medicine?q=${encodeURIComponent(clean(query))}&limit=${MEDICINE_LIMIT}`,
    );
    tooMany = result?.totalPages > 1;
    items = (result?.data || [])
      .filter((m) => m.active !== false && lower(m.name).includes(target))
      .map((m) => {
        const company = clean(m.companyName) || clean(m.company?.name);
        return {
          label: company ? `${clean(m.name)} · ${company}` : clean(m.name),
          supplierIds: (m.stockists || []).map(idOf),
        };
      });
  }

  const found = new Map();
  const listed = new Set();
  for (const { label, supplierIds } of items) {
    for (const id of supplierIds) {
      if (!directory.suppliers.has(id)) continue;
      listed.add(label);
      if (!found.has(id)) found.set(id, new Set());
      found.get(id).add(label);
    }
  }
  return {
    suppliers: [...found]
      .map(([id, names]) => ({ ...directory.suppliers.get(id), matches: [...names].sort(byName) }))
      .sort((a, b) => byName(a.matches[0], b.matches[0]) || a.name.localeCompare(b.name)),
    unlisted: [...new Set(items.map((i) => i.label))].filter((l) => !listed.has(l)).sort(byName),
    tooMany,
  };
}
