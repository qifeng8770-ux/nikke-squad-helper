const devices = [
  ['iPhone 全面屏',1290,2796], ['安卓全面屏',1080,2400],
  ['iPad 竖屏',2048,2732], ['iPad 横屏',2732,2048],
  ['电脑 2K',2560,1440], ['电脑 4K',3840,2160]
];
const $ = id => document.getElementById(id);
const studio = $('studio'), proof = $('proof'), device = $('device');
const buttons = studio.querySelectorAll('[data-export]');
let image, landscape, x, y, raf;
for (const [label,w,h] of devices) device.add(new Option(label + '  ' + w + '×' + h));

export function drag(surface, move, tap) {
  surface.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return;
    surface.setPointerCapture(e.pointerId);
    let last = e, moved = false;
    surface.onpointermove = p => {
      if (p.pointerId !== e.pointerId) return;
      if (!moved && Math.hypot(p.clientX-e.clientX, p.clientY-e.clientY) < 4) return;
      moved = true;
      move(p.clientX-last.clientX, p.clientY-last.clientY);
      last = p;
    };
    surface.onpointerup = p => {
      if (p.pointerId === e.pointerId && !moved) tap?.();
    };
    surface.onlostpointercapture = () => { surface.onpointermove = surface.onpointerup = null; };
  };
}

function draw(canvas, preview) {
  const [,w,h] = devices[device.selectedIndex];
  const ratio = preview ? 1100 / Math.max(w,h) : 1;
  canvas.width = Math.round(w*ratio);
  canvas.height = Math.round(h*ratio);
  const ctx = canvas.getContext('2d', {alpha:false});
  ctx.scale(canvas.width/w, canvas.height/h);
  ctx.imageSmoothingQuality = 'high';
  const style = $('paper').selectedIndex;
  const bg = ctx.createRadialGradient(w*.55,h*.4,0,w*.5,h*.5,Math.max(w,h)*.78);
  bg.addColorStop(0, ['#365674','#2c4851','#48747c','#202227'][style]);
  if (style === 2) bg.addColorStop(.45,'#393456');
  bg.addColorStop(1,style === 3 ? '#202227' : '#080f19');
  ctx.fillStyle = bg;
  ctx.fillRect(0,0,w,h);
  if (style === 1) {
    ctx.fillStyle = '#ffffff12';
    const step = Math.min(w,h)/16;
    for (let i=0;i<w;i+=step) ctx.fillRect(i,0,2,h);
    for (let i=0;i<h;i+=step) ctx.fillRect(0,i,w,2);
  }

  const fit = landscape ? Math.max(w/image.width,h/image.height) : Math.min(w/image.width,h/image.height);
  const factor = fit * Number($('scale').value);
  const iw = image.width*factor, ih = image.height*factor;
  ctx.drawImage(image, (w-iw)/2+x*w, (h-ih)/2+y*h, iw, ih);
  const vignette = ctx.createRadialGradient(w/2,h/2,0,w/2,h/2,Math.hypot(w,h)/2);
  vignette.addColorStop(.3,'transparent');
  vignette.addColorStop(1,'rgba(0,0,0,' + $('shade').value + ')');
  ctx.fillStyle = vignette;
  ctx.fillRect(0,0,w,h);
  if (preview && device.selectedIndex < 2 && $('safe').checked) {
    ctx.fillStyle = '#05091140';
    ctx.fillRect(0,0,w,h*.22);
    ctx.textAlign = 'center';
    ctx.fillStyle = 'white';
    ctx.font = '600 ' + w*.165 + 'px sans-serif';
    ctx.fillText('09:41',w/2,h*.135);
    ctx.font = '500 ' + w*.047 + 'px sans-serif';
    ctx.fillText('12月28日',w/2,h*.18);
  }
}

function refresh() {
  cancelAnimationFrame(raf);
  raf = requestAnimationFrame(() => {
    if (image?.naturalWidth && image.complete && studio.open) draw(proof, true);
  });
}
function reset() {
  x = 0;
  y = !landscape && device.selectedIndex < 2 ? .09 : 0;
  const [,w,h] = devices[device.selectedIndex];
  const phone = !landscape && device.selectedIndex < 2;
  $('scale').value = phone && image?.naturalWidth
    ? Math.min(1.3, .78 * Math.max(1,h*image.width/(w*image.height))) : 1;
  $('shade').value = .25;
  $('safe-label').hidden = device.selectedIndex >= 2;
  refresh();
}

drag(proof, (dx,dy) => { x += dx/proof.clientWidth; y += dy/proof.clientHeight; refresh(); });
studio.oninput = refresh;
device.onchange = reset;
$('reset-paper').onclick = reset;
studio.onclose = () => {
  image = null;
  proof.width = proof.height = 1;
};

export function openStudio(source, label, cg = false) {
  landscape = cg;
  const next = image = new Image();
  const url = source instanceof Blob ? URL.createObjectURL(source) : source;
  buttons.forEach(b => b.disabled = true);
  $('source-label').textContent = '正在读取高清素材…';
  studio.showModal();
  reset();
  next.onload = next.onerror = () => {
    if (source instanceof Blob) URL.revokeObjectURL(url);
    if (image !== next) return;
    if (!next.naturalWidth) {
      $('source-label').textContent = '原图暂不可用，请关闭后重试';
      return;
    }
    const hint = !cg && typeof source === 'string' && next.height <= 480 ? '头像回退' : '拖动画面调整位置';
    $('source-label').textContent = label + ' · ' + next.width + '×' + next.height + ' · ' + hint;
    buttons.forEach(b => b.disabled = false);
    reset();
  };
  next.src = url;
}

for (const button of buttons) button.onclick = async () => {
  const format = button.dataset.export;
  const output = document.createElement('canvas');
  const source = image;
  buttons.forEach(b => b.disabled = true);
  try {
    draw(output, false);
    const blob = await new Promise(resolve => output.toBlob(resolve, 'image/' + format, .96));
    if (image !== source) return;
    const link = document.createElement('a');
    link.download = 'NIKKE-' + output.width + 'x' + output.height + (format === 'png' ? '.png' : '.jpg');
    link.href = URL.createObjectURL(blob);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  } catch {
    $('source-label').textContent = '导出失败，请释放设备内存后重试';
  } finally {
    output.width = output.height = 1;
    if (image === source) buttons.forEach(b => b.disabled = false);
  }
};
