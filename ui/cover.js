// 화면 그림에서 개인정보가 있는 줄을 까맣게 칠한다. 자리는 0에서 1까지
export async function cover(b64, boxes) {
  if (!boxes.length) return b64;
  const i = new Image(); i.src = `data:image/jpeg;base64,${b64}`; await i.decode();
  const c = document.createElement('canvas'); c.width = i.width; c.height = i.height; const g = c.getContext('2d'); g.drawImage(i, 0, 0); g.fillStyle = '#000';
  for (const b of boxes) g.fillRect(b.x * i.width - 4, b.y * i.height - 4, b.w * i.width + 8, b.h * i.height + 8);
  return c.toDataURL('image/jpeg', 0.82).split(',')[1];
}
