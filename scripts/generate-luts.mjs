// Sinh 5 file LUT .cube có sẵn cho công cụ Preset / LUT (tab Sửa ảnh v2).
// File .cube là text thuần nên đẩy git được; chạy tự động qua predev/prebuild
// như generate-assets.mjs. Lưới 25 (25^3 = 15625 dòng mỗi file) — ffmpeg
// lut3d nội suy tetrahedral nên lưới 25 đủ mịn mà file vẫn nhẹ.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const SIZE = 25;

const clamp01 = (v) => Math.min(1, Math.max(0, v));
const luma = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b;
const sat = (r, g, b, s) => {
  const l = luma(r, g, b);
  return [l + (r - l) * s, l + (g - l) * s, l + (b - l) * s];
};
// Đường cong chữ S nhẹ quanh 0.5: out = in + a*sin((in-0.5)*PI)/PI... dùng
// dạng smoothstep pha trộn: out = in*(1-a) + smooth(in)*a.
const sCurve = (v, a) => {
  const s = v * v * (3 - 2 * v);
  return v * (1 - a) + s * a;
};
const lift = (v, black, gain) => black + v * gain;

const PRESETS = {
  // Ấm điện ảnh: ấm vùng sáng, hơi lạnh vùng tối (teal-orange nhẹ), S-curve.
  "warm-cinematic": (r, g, b) => {
    let [nr, ng, nb] = sat(r, g, b, 1.08);
    const l = luma(nr, ng, nb);
    nr += 0.05 * l; // ấm highlight
    nb -= 0.04 * l;
    nb += 0.03 * (1 - l); // lạnh shadow
    ng += 0.015 * (1 - l);
    return [sCurve(nr, 0.25), sCurve(ng, 0.25), sCurve(nb, 0.25)];
  },
  // Sạch tự nhiên: sáng nhẹ, tương phản mềm, màu trung tính.
  "clean-natural": (r, g, b) => {
    let [nr, ng, nb] = sat(r, g, b, 1.04);
    nr = sCurve(nr * 1.02 + 0.01, 0.12);
    ng = sCurve(ng * 1.02 + 0.01, 0.12);
    nb = sCurve(nb * 1.02 + 0.01, 0.12);
    return [nr, ng, nb];
  },
  // Đầy màu sắc: bão hòa mạnh + tương phản rõ.
  vivid: (r, g, b) => {
    let [nr, ng, nb] = sat(r, g, b, 1.38);
    return [sCurve(nr, 0.3), sCurve(ng, 0.3), sCurve(nb, 0.3)];
  },
  // Mờ phim: nâng điểm đen, hạ bão hòa, tương phản mềm (fade film).
  "film-fade": (r, g, b) => {
    let [nr, ng, nb] = sat(r, g, b, 0.84);
    nr = lift(sCurve(nr, 0.08), 0.07, 0.88);
    ng = lift(sCurve(ng, 0.08), 0.07, 0.88);
    nb = lift(sCurve(nb, 0.08), 0.075, 0.88);
    return [nr, ng, nb];
  },
  // Đơn sắc: đen trắng tương phản vừa.
  mono: (r, g, b) => {
    const l = sCurve(luma(r, g, b), 0.18);
    return [l, l, l];
  },
};

function cubeText(title, fn) {
  const lines = [
    `TITLE "${title}"`,
    `LUT_3D_SIZE ${SIZE}`,
    "DOMAIN_MIN 0.0 0.0 0.0",
    "DOMAIN_MAX 1.0 1.0 1.0",
  ];
  const d = SIZE - 1;
  // Thứ tự .cube chuẩn: đỏ chạy nhanh nhất, rồi xanh lá, xanh dương chậm nhất.
  for (let bi = 0; bi < SIZE; bi++) {
    for (let gi = 0; gi < SIZE; gi++) {
      for (let ri = 0; ri < SIZE; ri++) {
        const [r, g, b] = fn(ri / d, gi / d, bi / d);
        lines.push(
          `${clamp01(r).toFixed(6)} ${clamp01(g).toFixed(6)} ${clamp01(b).toFixed(6)}`
        );
      }
    }
  }
  return lines.join("\n") + "\n";
}

mkdirSync(join(root, "resources", "luts"), { recursive: true });
for (const [id, fn] of Object.entries(PRESETS)) {
  writeFileSync(join(root, "resources", "luts", `${id}.cube`), cubeText(id, fn));
}
console.log("luts regenerated:", Object.keys(PRESETS).join(", "));
