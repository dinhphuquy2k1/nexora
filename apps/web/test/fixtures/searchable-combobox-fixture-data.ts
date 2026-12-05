export interface FixtureEntity {
  id: string;
  name: string;
  code: string;
  phone: string;
  group: "alpha" | "beta";
  inactive?: boolean;
}

const TOTAL_RECORDS = 1000;

export const DATASET: FixtureEntity[] = Array.from(
  { length: TOTAL_RECORDS },
  (_, i) => {
    const num = String(i + 1).padStart(4, "0");
    if (i === 0) {
      return {
        id: "ent-0001",
        name: "Nguyễn Thị Lan",
        code: "ENT-0001",
        phone: "0988 123 456",
        group: "alpha",
      };
    }
    if (i === 1) {
      return {
        id: "ent-0002",
        name: "Nguyễn Thị Lan",
        code: "ENT-0002",
        phone: "0988 777 888",
        group: "alpha",
      };
    }
    if (i === 2) {
      return {
        id: "ent-0003",
        name: "Trần Hoàng Long (Ngừng)",
        code: "ENT-0003",
        phone: "0909 555 666",
        group: "alpha",
        inactive: true,
      };
    }
    if (i === 3) {
      return {
        id: "ent-0004",
        name: "Công ty TNHH Thương Mại & Dịch Vụ Quốc Tế Sao Việt Nam",
        code: "ENT-0004",
        phone: "024 3888 9999",
        group: "beta",
      };
    }
    return {
      id: `ent-${num}`,
      name: `Hồ sơ mẫu ${num}`,
      code: `ENT-${num}`,
      phone: `0912 ${num.slice(0, 3)} ${num.slice(1)}`,
      group: i % 3 === 0 ? "beta" : "alpha",
    };
  },
);
