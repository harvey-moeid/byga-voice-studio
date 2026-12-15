'use strict';

// Tombol unduh SRT dan JSON di bawah hasil render.
// Memakai STORAGE, listDir, fetchBlob, showErr, el, $ dari app.js (dimuat lebih dulu)
// dan membungkus showResults agar tombol muncul baik setelah render maupun dari Riwayat.
(function () {
  const EXTRA = [
    { name: 'output.srt', label: 'Unduh SRT', type: 'application/x-subrip', ext: 'srt' },
    { name: 'output.json', label: 'Unduh JSON', type: 'application/json', ext: 'json' }
  ];
  const original = showResults;

  showResults = async function (jobId, runId) {
    await original(jobId, runId);
    const files = await listDir(STORAGE, 'jobs/' + jobId + '/runs/' + runId);
    const by = {};
    files.filter((f) => f.type === 'file').forEach((f) => { by[f.name] = f; });
    const box = $('results');
    EXTRA.forEach((x) => {
      const f = by[x.name];
      if (!f) return;
      box.append(el('button', {
        type: 'button', text: x.label, onclick: async (e) => {
          const b = e.currentTarget;
          b.disabled = true;
          try {
            const url = URL.createObjectURL(await fetchBlob(STORAGE, f.path, x.type));
            const a = el('a', { href: url, download: jobId + '.' + x.ext });
            document.body.append(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 60000);
          } catch (err) { showErr(err); } finally { b.disabled = false; }
        }
      }));
    });
  };
})();
