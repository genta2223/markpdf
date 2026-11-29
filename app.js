/**
 * MarkPDF - AI出力・画像コピペ即PDFエディタ (公開実用版)
 * 純粋な HTML / CSS / Vanilla JS のみで構築（外部API通信一切なし）
 */

// --- 1. IndexedDB による画像データ永続化管理 ---
const DB_NAME = 'MarkPdfDB';
const DB_VERSION = 1;
const STORE_NAME = 'images';
let db = null;

function initDB() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = (e) => {
      const dbInstance = e.target.result;
      if (!dbInstance.objectStoreNames.contains(STORE_NAME)) {
        dbInstance.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    request.onsuccess = (e) => {
      db = e.target.result;
      resolve(db);
    };
    request.onerror = (e) => reject(e);
  });
}

function saveImageToDB(id, dataUrl, name) {
  return new Promise((resolve, reject) => {
    if (!db) return resolve();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.put({ id, dataUrl, name, createdAt: Date.now() });
    tx.oncomplete = () => resolve();
    tx.onerror = (e) => reject(e);
  });
}

function getAllImagesFromDB() {
  return new Promise((resolve) => {
    if (!db) return resolve({});
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const request = store.getAll();
    request.onsuccess = () => {
      const map = {};
      (request.result || []).forEach(item => {
        map[item.id] = item;
      });
      resolve(map);
    };
    request.onerror = () => resolve({});
  });
}

function deleteImageFromDB(id) {
  return new Promise((resolve) => {
    if (!db) return resolve();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => resolve();
  });
}

function clearAllImagesFromDB() {
  return new Promise((resolve) => {
    if (!db) return resolve();
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.clear();
    tx.oncomplete = () => resolve();
  });
}

// メモリ上の画像キャッシュ: id -> { id, dataUrl, name }
const imageCache = {};

// --- 2. クライアントサイド画像自動圧縮（Canvasによる最大1600px制限） ---
const MAX_IMAGE_WIDTH = 1600;

function compressImage(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        let width = img.width;
        let height = img.height;

        // 横幅が MAX_IMAGE_WIDTH を超える場合は比率を保って縮小
        if (width > MAX_IMAGE_WIDTH) {
          height = Math.round((height * MAX_IMAGE_WIDTH) / width);
          width = MAX_IMAGE_WIDTH;
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        // JPEG 圧縮 (品質 0.88)
        const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.88);
        resolve(compressedDataUrl);
      };
      img.onerror = () => reject(new Error('画像の読み込みに失敗しました'));
      img.src = e.target.result;
    };
    reader.onerror = () => reject(new Error('ファイルの読み込みに失敗しました'));
    reader.readAsDataURL(file);
  });
}

// --- 3. 動的サンプルグラフ（Canvas で描画するビジネスレポート図表）の生成 ---
function generateSampleChartDataUrl() {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 540;
  const ctx = canvas.getContext('2d');

  // 背景
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // 枠線
  ctx.strokeStyle = '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, canvas.width - 20, canvas.height - 20);

  // サブ情報（単位・調査対象情報）のみ表示し、タイトルは <figcaption> に任せて重複を解消
  ctx.fillStyle = '#475569';
  ctx.font = 'bold 22px "Segoe UI", "Yu Gothic UI", sans-serif';
  ctx.fillText('四半期別 作業時間削減と生産性向上推移（単位: 時間/月、調査対象: 120名）', 50, 65);

  // グラフエリア設定
  const originX = 120;
  const originY = 440;
  const chartW = 980;
  const chartH = 280;

  // 目盛り線
  ctx.strokeStyle = '#f1f5f9';
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i++) {
    const y = originY - (chartH / 4) * i;
    ctx.beginPath();
    ctx.moveTo(originX, y);
    ctx.lineTo(originX + chartW, y);
    ctx.stroke();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '16px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`${i * 25}h`, originX - 15, y + 6);
  }

  // データ定義
  const quarters = ['2025 Q1 (導入前)', '2025 Q2 (試用期)', '2025 Q3 (本格運用)', '2025 Q4 (定着期)'];
  const beforeData = [100, 92, 60, 24]; // 従来作業時間（低減）
  const productivity = [20, 38, 75, 95]; // 生産性指標（上昇）

  const barW = 75;
  const gap = chartW / quarters.length;

  quarters.forEach((q, idx) => {
    const x = originX + gap * idx + 70;

    // 従来作業時間バー（青グラデーション）
    const bHeight = (beforeData[idx] / 100) * chartH;
    const grad1 = ctx.createLinearGradient(0, originY - bHeight, 0, originY);
    grad1.addColorStop(0, '#3b82f6');
    grad1.addColorStop(1, '#1d4ed8');
    ctx.fillStyle = grad1;
    ctx.beginPath();
    ctx.roundRect(x, originY - bHeight, barW, bHeight, [6, 6, 0, 0]);
    ctx.fill();

    // 数値表示
    ctx.fillStyle = '#1e3a8a';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${beforeData[idx]}h`, x + barW / 2, originY - bHeight - 10);

    // 生産性バー（緑グラデーション）
    const pHeight = (productivity[idx] / 100) * chartH;
    const grad2 = ctx.createLinearGradient(0, originY - pHeight, 0, originY);
    grad2.addColorStop(0, '#10b981');
    grad2.addColorStop(1, '#047857');
    ctx.fillStyle = grad2;
    ctx.beginPath();
    ctx.roundRect(x + barW + 12, originY - pHeight, barW, pHeight, [6, 6, 0, 0]);
    ctx.fill();

    // 数値表示
    ctx.fillStyle = '#065f46';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText(`+${productivity[idx]}%`, x + barW + 12 + barW / 2, originY - pHeight - 10);

    // X軸ラベル
    ctx.fillStyle = '#334155';
    ctx.font = '16px "Yu Gothic UI", sans-serif';
    ctx.fillText(q, x + barW + 6, originY + 30);
  });

  // 凡例
  ctx.fillStyle = '#2563eb';
  ctx.fillRect(820, 48, 22, 14);
  ctx.fillStyle = '#334155';
  ctx.font = '15px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('平均残業・作業時間', 850, 60);

  ctx.fillStyle = '#10b981';
  ctx.fillRect(820, 74, 22, 14);
  ctx.fillStyle = '#334155';
  ctx.fillText('業務達成スコア', 850, 86);

  return canvas.toDataURL('image/png');
}

// --- 4. marked.js のカスタムレンダラー（画像IDを実データに解決） ---
function setupMarked() {
  const renderer = new marked.Renderer();

  renderer.image = function(token) {
    let href = token.href || '';
    const text = token.text || '';
    const title = token.title ? ` title="${token.title}"` : '';

    if (href.startsWith('image:')) {
      const imgId = href.replace('image:', '').trim();
      const cached = imageCache[imgId];
      if (cached && cached.dataUrl) {
        href = cached.dataUrl;
      }
    }

    const captionHtml = text ? `<figcaption>${text}</figcaption>` : '';
    return `<figure class="content-figure"><img src="${href}" alt="${text}"${title}>${captionHtml}</figure>`;
  };

  marked.use({
    renderer: renderer,
    gfm: true,
    breaks: true
  });
}

// --- 5. DOM 要素の参照 ---
const editor = document.getElementById('editor');
const previewScrollWrapper = document.getElementById('preview-scroll-wrapper') || document.querySelector('.preview-scroll-wrapper');
const previewPage = document.getElementById('preview-page');
const previewContent = document.getElementById('preview-content');
const themeSelect = document.getElementById('theme-select');
const zoomStatus = document.getElementById('zoom-status');
const charCount = document.getElementById('char-count');
const saveStatus = document.getElementById('save-status');
const imageTray = document.getElementById('image-tray');
const imageCount = document.getElementById('image-count');
const trayItems = document.getElementById('tray-items');
const dropOverlay = document.getElementById('drop-overlay');
const fileInput = document.getElementById('file-input');
const mdFileInput = document.getElementById('md-file-input');
const resizer = document.getElementById('resizer');
const editorPane = document.querySelector('.editor-pane');

// --- 6. 初期サンプル Markdown テキスト ---
const INITIAL_SAMPLE_MARKDOWN = `# AI導入成果報告書：ドキュメント自動整形による業務効率化

---

## 1. 導入背景と目的

全社的なDX推進の一環として、各事業部における**非構造化テキスト（AI出力ログ・議事録・顧客フィードバック）のレポート化および顧客向け PDF 出力業務**の自動化を行いました。

> **本取り組みの目的:**  
> 「VS Code や高価なデザインソフトを使わず、ブラウザのコピペ操作だけで 10 秒以内に商業品質の A4 PDF を出力する」環境を構築し、全社的な業務リードタイムを大幅に圧縮すること。

---

## 2. 定量的導入効果（三線表）

| 評価指標 | 導入前（従来手動） | 導入後（MarkPDF） | 改善率 | 主な要因 |
| :--- | :--- | :--- | :--- | :--- |
| **資料作成平均所要時間** | 4.8 時間 | **0.4 時間** | **-91.6%** | AI出力テキストの直接流し込み |
| **図表挿入・位置調整時間** | 45 分 | **2 分** | **-95.5%** | **Ctrl+V で即座にID短縮挿入** |
| **印刷時のレイアウト崩れ** | 頻発（月平均24件） | **0 件** | **100% 撲滅** | **1ページ1画像の自動改ページ制御** |
| **情報漏洩インシデント** | 懸念あり | **0 件** | **完全安全** | **完全クライアントサイド処理** |

---

## 3. 四半期別実績推移グラフ

![図 1.1：AI導入による四半期別 作業時間削減と生産性向上推移](image:sample_chart_1)

---

## 4. セキュリティとデータ保護方針

本システムは、外部への API 通信やクラウドサーバーへのデータ送信を一切行いません。機密性の高い社内データや顧客情報が含まれる場合でも、安全にローカルブラウザ内で PDF 化が完結します。

\`\`\`python
# 完全クライアントサイドのゼロ送信アーキテクチャ
def verify_security_boundary():
    external_network_requests = 0
    assert external_network_requests == 0, "No data leaves this browser."
    return "All processing is purely local!"
\`\`\`

> **運用上の注意:**  
> A4 印刷時における画像の突き抜けや改ページまたぎを防ぐため、**1ページにつき画像1枚までの自動配置ルール**が常時適用されます。
`;

// --- 7. プレビュー更新と「1ページ1画像」の自動改ページ制御 ---
function renderMarkdown() {
  const mdText = editor.value;

  // marked.js による Markdown パース
  const rawHtml = marked.parse(mdText);

  // DOMPurify による堅牢な XSS サニタイズ
  // 自作の figure, figcaption, class 属性, image: / data: スキームは維持
  let cleanHtml = rawHtml;
  if (window.DOMPurify) {
    cleanHtml = DOMPurify.sanitize(rawHtml, {
      ADD_TAGS: ['figure', 'figcaption'],
      ADD_ATTR: ['loading', 'target', 'class'],
      ALLOWED_URI_REGEXP: /^(?:(?:(?:f|ht)tps?|mailto|tel|callto|cid|xmpp|image|blob|data):|[^a-z]|[a-z+.\-]+(?:[^a-z+.\-:]|$))/i
    });
  }

  previewContent.innerHTML = cleanHtml;
  charCount.textContent = `${mdText.length} 文字`;

  // 見出し（H1〜H4）と直後の画像・表を <div class="keep-with-next"> でグループ化（改ページ分断防止）
  groupHeadingsWithMedia();

  // 「1ページ1画像」の自動改ページ制約を適用
  enforceOneImagePerPage();

  // localStorage への保存
  localStorage.setItem('markpdf_content', mdText);
  saveStatus.textContent = '💾 自動保存済み';
}

/**
 * 見出し（H1〜H4）の直後に画像（figure / img）や表（table）が続く場合、
 * 空の <p> タグを除去したうえで <div class="keep-with-next"> でグループ化し、
 * 見出しだけ前のページに取り残される分断を確実に防止する
 */
function groupHeadingsWithMedia() {
  // marked.js が <p><figure>...</figure></p> を出力した際に HTML5 パーサーが生成する空の <p></p> を除去
  previewContent.querySelectorAll('p').forEach(p => {
    if (p.textContent.trim() === '' && p.children.length === 0) {
      p.remove();
    }
  });

  function isGroupableTarget(el) {
    if (!el) return false;
    const tag = el.tagName;
    if (tag === 'FIGURE' || tag === 'TABLE' || tag === 'IMG') {
      return true;
    }
    if (tag === 'P' && el.querySelector('img, figure, table') && el.textContent.trim() === '') {
      return true;
    }
    if (el.classList && el.classList.contains('keep-with-next')) {
      return true;
    }
    return false;
  }

  // 連続する見出し（例: H2 -> H3 -> Figure）にも対応できるよう逆順で走査
  const headings = Array.from(previewContent.querySelectorAll('h1, h2, h3, h4')).reverse();
  headings.forEach(heading => {
    const next = heading.nextElementSibling;
    if (!isGroupableTarget(next)) return;

    if (next.classList && next.classList.contains('keep-with-next')) {
      next.insertBefore(heading, next.firstChild);
    } else {
      const wrapper = document.createElement('div');
      wrapper.className = 'keep-with-next';
      heading.parentNode.insertBefore(wrapper, heading);
      wrapper.appendChild(heading);
      wrapper.appendChild(next);
    }
  });
}

/**
 * プレビュー内の画像要素を走査し、
 * 2枚目以降の画像（またはその親 .keep-with-next グループ / 直前見出し）に
 * 自動改ページクラス（auto-page-break）を付与する
 */
function enforceOneImagePerPage() {
  // すべての要素から一旦改ページクラスを除去
  previewContent.querySelectorAll('.auto-page-break').forEach(el => {
    el.classList.remove('auto-page-break');
  });

  const figures = previewContent.querySelectorAll('figure.content-figure, img:not(figure img)');
  if (figures.length <= 1) return;

  // グループ外の見出し（HR を挟む場合など）も探索するヘルパー
  function getOuterBreakTarget(fig) {
    const keepGroup = fig.closest('.keep-with-next');
    const base = keepGroup || fig;
    let prev = base.previousElementSibling;
    while (prev) {
      if (['H1', 'H2', 'H3', 'H4'].includes(prev.tagName)) {
        return prev;
      }
      if (prev.tagName === 'HR') {
        prev = prev.previousElementSibling;
        continue;
      }
      break;
    }
    return base;
  }

  // 「1ページ1画像」ルール：2枚目以降の画像（または .keep-with-next グループ）に改ページを付与
  figures.forEach((fig, index) => {
    if (index > 0) {
      const target = getOuterBreakTarget(fig);
      target.classList.add('auto-page-break');
    }
  });
}

let saveTimer = null;
editor.addEventListener('input', () => {
  saveStatus.textContent = '✏️ 入力中...';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    renderMarkdown();
  }, 100);
});

// --- 8. 画像の登録・圧縮・ID化・カーソル位置への挿入 ---
let imageCounter = 0;

async function handleImageFile(file) {
  if (!file || !file.type.startsWith('image/')) return;

  saveStatus.textContent = '⚡ 画像圧縮中...';

  try {
    // Canvas で最大横幅 1600px に自動圧縮
    const compressedDataUrl = await compressImage(file);

    imageCounter++;
    const id = `img_${Date.now()}_${imageCounter}`;
    const name = file.name || `image_${imageCounter}.png`;

    // キャッシュと IndexedDB に保存
    imageCache[id] = { id, dataUrl: compressedDataUrl, name };
    await saveImageToDB(id, compressedDataUrl, name);

    // エディタのカーソル位置に短い参照記号を挿入
    insertAtCursor(`\n![${name}](image:${id})\n`);

    updateImageTray();
    renderMarkdown();
  } catch (err) {
    console.error('画像圧縮エラー:', err);
    alert('画像の処理に失敗しました: ' + err.message);
  } finally {
    saveStatus.textContent = '💾 自動保存済み';
  }
}

function insertAtCursor(text) {
  const start = editor.selectionStart;
  const end = editor.selectionEnd;
  const current = editor.value;

  editor.value = current.substring(0, start) + text + current.substring(end);
  editor.selectionStart = editor.selectionEnd = start + text.length;
  editor.focus();
}

// クリップボードからの直接画像ペースト（Ctrl + V）
editor.addEventListener('paste', (e) => {
  const items = (e.clipboardData || e.originalEvent.clipboardData).items;
  let hasImage = false;

  for (let i = 0; i < items.length; i++) {
    if (items[i].type.indexOf('image') !== -1) {
      const file = items[i].getAsFile();
      handleImageFile(file);
      hasImage = true;
    }
  }

  // 画像が含まれていた場合はデフォルトのペースト（Base64の文字直貼り）を防止
  if (hasImage) {
    e.preventDefault();
  }
});

// ドラッグ＆ドロップ対応
const dropzone = document.getElementById('editor-dropzone');

['dragenter', 'dragover'].forEach(eventName => {
  dropzone.addEventListener(eventName, (e) => {
    e.preventDefault();
    dropOverlay.classList.add('active');
  });
});

['dragleave', 'drop'].forEach(eventName => {
  dropzone.addEventListener(eventName, (e) => {
    e.preventDefault();
    dropOverlay.classList.remove('active');
  });
});

dropzone.addEventListener('drop', (e) => {
  const dt = e.dataTransfer;
  const files = dt.files;
  if (files && files.length > 0) {
    Array.from(files).forEach(file => {
      if (file.type.startsWith('image/')) {
        handleImageFile(file);
      }
    });
  }
});

// 画像ファイル選択ダイアログ
fileInput.addEventListener('change', (e) => {
  const files = e.target.files;
  if (files && files.length > 0) {
    Array.from(files).forEach(file => handleImageFile(file));
  }
  fileInput.value = '';
});

// --- 9. 画像管理トレイの更新 ---
function updateImageTray() {
  const keys = Object.keys(imageCache);
  imageCount.textContent = keys.length;
  trayItems.innerHTML = '';

  if (keys.length === 0) {
    imageTray.style.display = 'none';
    return;
  }
  imageTray.style.display = 'flex';

  keys.forEach(id => {
    const item = imageCache[id];
    const card = document.createElement('div');
    card.className = 'tray-card';

    card.innerHTML = `
      <img src="${item.dataUrl}" class="tray-thumb" alt="${item.name}" title="クリックで本文に再挿入">
      <span class="tray-name" title="${item.name}">${id}</span>
      <span class="tray-delete" title="画像を削除">✕</span>
    `;

    // サムネイルクリックで再挿入
    card.querySelector('.tray-thumb').addEventListener('click', () => {
      insertAtCursor(`\n![${item.name}](image:${id})\n`);
      renderMarkdown();
    });

    // 削除ボタン
    card.querySelector('.tray-delete').addEventListener('click', async (e) => {
      e.stopPropagation();
      delete imageCache[id];
      await deleteImageFromDB(id);
      updateImageTray();
      renderMarkdown();
    });

    trayItems.appendChild(card);
  });
}

// --- 10. ツールバーの補助ボタン ---
document.querySelectorAll('.tool-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const insertStr = btn.getAttribute('data-insert');
    const wrapStr = btn.getAttribute('data-wrap');

    if (insertStr) {
      insertAtCursor(insertStr);
    } else if (wrapStr) {
      const start = editor.selectionStart;
      const end = editor.selectionEnd;
      const selected = editor.value.substring(start, end) || 'テキスト';
      const replacement = `${wrapStr}${selected}${wrapStr}`;
      editor.value = editor.value.substring(0, start) + replacement + editor.value.substring(end);
      editor.selectionStart = start + wrapStr.length;
      editor.selectionEnd = start + wrapStr.length + selected.length;
      editor.focus();
    }
    renderMarkdown();
  });
});

// --- 11. 入出力・サンプル管理ボタンの充実 ---

// .md 読込
document.getElementById('btn-open-md').addEventListener('click', () => {
  mdFileInput.click();
});

mdFileInput.addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (file) {
    const reader = new FileReader();
    reader.onload = (ev) => {
      editor.value = ev.target.result;
      renderMarkdown();
    };
    reader.readAsText(file, 'utf-8');
  }
  mdFileInput.value = '';
});

// .md 保存
document.getElementById('btn-save-md').addEventListener('click', () => {
  const content = editor.value;
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `report_${new Date().toISOString().slice(0, 10)}.md`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
});

// サンプル復元
document.getElementById('btn-load-sample').addEventListener('click', async () => {
  if (confirm('現在の内容をサンプルレポートで復元しますか？')) {
    // サンプルチャートを生成して登録
    const sampleChartData = generateSampleChartDataUrl();
    imageCache['sample_chart_1'] = {
      id: 'sample_chart_1',
      dataUrl: sampleChartData,
      name: '四半期推移グラフ.png'
    };
    await saveImageToDB('sample_chart_1', sampleChartData, '四半期推移グラフ.png');

    editor.value = INITIAL_SAMPLE_MARKDOWN;
    updateImageTray();
    renderMarkdown();
  }
});

// 新規クリア
document.getElementById('btn-clear').addEventListener('click', async () => {
  if (confirm('エディタの内容と挿入画像をすべてクリアしますか？')) {
    editor.value = '';
    for (const key of Object.keys(imageCache)) {
      delete imageCache[key];
    }
    await clearAllImagesFromDB();
    updateImageTray();
    renderMarkdown();
  }
});

// デザインプリセット切り替え
themeSelect.addEventListener('change', () => {
  const selectedTheme = themeSelect.value;
  previewPage.className = `a4-page theme-${selectedTheme}`;
  localStorage.setItem('markpdf_theme', selectedTheme);
});

// --- PDF ハイブリッド出力（PCはベクター印刷 / スマホ・アプリ内ブラウザは直接PDFダウンロード） ---
const btnPrint = document.getElementById('btn-print');
const inAppBanner = document.getElementById('inapp-browser-banner');
const inAppBannerText = document.getElementById('inapp-banner-text') || document.querySelector('.inapp-banner-text');
const btnCloseInAppBanner = document.getElementById('btn-close-inapp-banner');
const appToast = document.getElementById('app-toast');
let isGeneratingPdf = false;
let toastTimer = null;

/**
 * iOS（iPhone / iPad / iPod、iPadOS デスクトップモード含む）判定
 */
function isIOSDevice() {
  const ua = navigator.userAgent || '';
  return /iPhone|iPad|iPod/i.test(ua) || (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
}

/**
 * SNS・アプリ内ブラウザ（WebView）の種別を判定する
 * @returns {'x' | 'line' | 'other' | null}
 */
function detectInAppBrowserType(uaOverride, referrerOverride) {
  const ua = typeof uaOverride === 'string' ? uaOverride : (navigator.userAgent || '');
  const ref = typeof referrerOverride === 'string' ? referrerOverride : (document.referrer || '');

  // 1. LINE アプリ内ブラウザ（Android 版 LINE は '; wv)' も含むため最優先で判定）
  if (/Line\//i.test(ua)) {
    return 'line';
  }

  // 2. Instagram / Facebook / TikTok / WeChat / Slack / Discord 等の明示的アプリ内ブラウザ
  if (/(Instagram|FBAN|FBAV|FB_IAB|MicroMessenger|BytedanceWebview|TikTok|musical_ly|Slack|Discord)/i.test(ua)) {
    return 'other';
  }

  // 3. X（Twitter）アプリ内ブラウザ（明示UA、com.twitter.android、X-Client 等）
  if (/(Twitter|TwitterAndroid|com\.twitter\.android|X-Client)/i.test(ua)) {
    return 'x';
  }

  // Android 汎用 WebView（; wv）または iOS アプリ内 WKWebView（Safari/ 等の通常ブラウザ識別子がない状態）
  const isAndroidWebView = /;\s*wv\)|\bwv\b/i.test(ua) && /Android/i.test(ua);
  const isIOSBareWebView = (/iPhone|iPad|iPod/i.test(ua)) &&
    /AppleWebKit/i.test(ua) &&
    !/(Safari\/|CriOS\/|FxiOS\/|EdgiOS\/|OPiOS\/)/i.test(ua);

  if (isAndroidWebView || isIOSBareWebView) {
    // リファラが t.co / x.com / twitter.com の場合は X アプリ内 WebView と判定
    if (/\/\/(t\.co|([a-z0-9-]+\.)?(twitter|x)\.com)(\/|$)/i.test(ref)) {
      return 'x';
    }
    return 'other';
  }

  return null;
}

/**
 * X / LINE / Instagram / Facebook 等の SNS・アプリ内ブラウザ（WebView）判定
 */
function isInAppBrowser() {
  return detectInAppBrowserType() !== null;
}

/**
 * アプリ内ブラウザ種別に応じた最適な案内メッセージを返す
 */
function getInAppBrowserMessage(appType) {
  if (appType === 'x') {
    return '💡 X内ブラウザではPDF保存が制限される場合があります。画面下のURL欄横「⋮」→「ブラウザで開く」をおすすめします';
  }
  if (appType === 'line') {
    return '💡 LINE内ブラウザではPDF保存が制限される場合があります。画面右下の「⋮」→「デフォルトのブラウザで開く」をおすすめします';
  }
  return '💡 アプリ内ブラウザではPDF保存が制限される場合があります。メニュー（⋮ や共有）から「Chrome / Safari で開く」をおすすめします';
}

/**
 * 画面下部にトースト通知を数秒間表示する
 */
function showToast(message, durationMs = 5500) {
  if (!appToast) return;
  clearTimeout(toastTimer);
  appToast.textContent = message;
  appToast.hidden = false;
  requestAnimationFrame(() => {
    appToast.classList.add('visible');
  });
  toastTimer = setTimeout(() => {
    appToast.classList.remove('visible');
    setTimeout(() => {
      if (!appToast.classList.contains('visible')) {
        appToast.hidden = true;
      }
    }, 250);
  }, durationMs);
}

/**
 * SNS アプリ内ブラウザ検知時にアプリ別の最適な案内文で上部バナーを表示する
 */
function initInAppBrowserNotice() {
  if (!inAppBanner) return;
  const appType = detectInAppBrowserType();
  if (appType) {
    if (inAppBannerText) {
      inAppBannerText.textContent = getInAppBrowserMessage(appType);
    }
    inAppBanner.hidden = false;
  }
  if (btnCloseInAppBanner) {
    btnCloseInAppBanner.addEventListener('click', () => {
      inAppBanner.hidden = true;
    });
  }
}

/**
 * スマホ・タブレット（768px以下 / Android / iOS / iPadOS）、SNSアプリ内ブラウザ（WebView）、
 * または window.print 非対応環境かどうかを判定する
 */
function shouldUseDirectPdfDownload() {
  if (typeof window.print !== 'function') {
    return true;
  }
  if (window.matchMedia && window.matchMedia('(max-width: 768px)').matches) {
    return true;
  }
  if (navigator.userAgentData && navigator.userAgentData.mobile) {
    return true;
  }
  const ua = navigator.userAgent || '';
  const isMobileOrTabletUA = /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || isIOSDevice();
  return isMobileOrTabletUA || isInAppBrowser();
}

/**
 * プレビュー先頭の見出しから安全な PDF ファイル名を生成する
 */
function resolvePdfFilename() {
  const headingEl = previewContent.querySelector('h1, h2');
  if (headingEl && headingEl.textContent) {
    const cleaned = headingEl.textContent
      .trim()
      .replace(/[\\/:*?"<>|\r\n\t]+/g, '_')
      .replace(/\s+/g, '_')
      .slice(0, 48);
    if (cleaned.length > 0) {
      return `${cleaned}.pdf`;
    }
  }
  return 'markpdf_document.pdf';
}

/**
 * 画面上の親コンテナ余白・スクロール位置・--preview-zoom の影響を一切受けないよう、
 * document.body 直下に A4 幅（794px）固定の画面外クリーン・クローンを一時生成し、
 * html2pdf.js で左右均等・見切れゼロの A4 PDF を直接生成・ダウンロードする
 */
async function exportDirectPdf() {
  if (isGeneratingPdf) return;
  if (typeof window.html2pdf !== 'function') {
    if (typeof window.print === 'function') {
      window.print();
    }
    return;
  }

  isGeneratingPdf = true;
  const originalBtnHtml = btnPrint.innerHTML;
  btnPrint.disabled = true;
  btnPrint.textContent = '⏳ PDF生成中...';
  if (saveStatus) saveStatus.textContent = '⏳ PDF生成中...';

  let sandbox = null;

  try {
    // 1. document.body 直下に一時的な画面外クリーン・コンテナ（794px固定）を構築
    sandbox = document.createElement('div');
    sandbox.className = 'pdf-clean-sandbox no-print';
    sandbox.setAttribute('aria-hidden', 'true');

    // 2. 現在のテーマクラス（theme-business / theme-academic / theme-simple）と .a4-page を引き継いだクローンを作成
    const selectedTheme = (themeSelect && themeSelect.value) ? themeSelect.value : 'business';
    const cleanClone = previewPage.cloneNode(true);
    cleanClone.removeAttribute('id');
    cleanClone.style.removeProperty('--preview-zoom');
    cleanClone.className = `a4-page theme-${selectedTheme} pdf-clean-clone`;

    const clonedBody = cleanClone.querySelector('#preview-content');
    if (clonedBody) {
      clonedBody.removeAttribute('id');
    }

    sandbox.appendChild(cleanClone);
    document.body.appendChild(sandbox);

    // クローン内の画像デコードとレイアウト確定を待機
    const clonedImgs = Array.from(cleanClone.querySelectorAll('img'));
    await Promise.all(clonedImgs.map((img) => {
      if (img.complete) return Promise.resolve();
      return new Promise((res) => {
        img.onload = res;
        img.onerror = res;
      });
    }));
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

    const filename = resolvePdfFilename();
    const opt = {
      // 左右余白（各20mm ≒ 75px）は 794px クローン内部の box-sizing: border-box パディングで均等確保し、
      // 上下余白（上18mm・下20mm）のみ jsPDF ページマージンで全ページに付与することで座標ズレを完全排除
      margin: [18, 0, 20, 0],
      filename: filename,
      image: { type: 'jpeg', quality: 0.95 },
      html2canvas: {
        windowWidth: 794,
        width: 794,
        x: 0,
        y: 0,
        scrollX: 0,
        scrollY: 0,
        scale: 2,
        useCORS: true,
        backgroundColor: '#ffffff'
      },
      jsPDF: {
        unit: 'mm',
        format: 'a4',
        orientation: 'portrait'
      },
      pagebreak: {
        mode: ['css', 'legacy'],
        before: '.auto-page-break',
        avoid: ['.keep-with-next', 'figure', 'table', 'pre', 'blockquote', 'tr', 'h1', 'h2', 'h3', 'h4']
      }
    };

    // 3. クリーン・クローンから PDF を生成し、各ページ下部中央にページ番号（1 / N）を印字
    const worker = window.html2pdf().set(opt).from(cleanClone).toPdf();
    const pdf = await worker.get('pdf');
    const totalPages = pdf.internal.getNumberOfPages();
    pdf.setFontSize(9);
    pdf.setTextColor(100, 116, 139); // #64748b
    for (let i = 1; i <= totalPages; i++) {
      pdf.setPage(i);
      pdf.text(`${i} / ${totalPages}`, 105, 287, { align: 'center' });
    }

    const pdfBlob = pdf.output('blob');
    const blobUrl = URL.createObjectURL(pdfBlob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(blobUrl), 60000);

    if (saveStatus) saveStatus.textContent = '✅ PDFダウンロード完了';
    if (isIOSDevice()) {
      showToast('✅ PDFを作成しました（Safariで開いた場合は下の共有ボタンから『“ファイル”に保存』できます）', 5500);
    }
  } catch (err) {
    console.error('Direct PDF generation error:', err);
    if (saveStatus) saveStatus.textContent = '⚠️ PDF生成エラー';
    alert('PDFの生成中にエラーが発生しました。もう一度お試しください。');
  } finally {
    // 4. 一時クリーン・コンテナを確実に破棄し、ボタン状態を復元（画面側プレビューは一切揺れない）
    if (sandbox && sandbox.parentNode) {
      sandbox.parentNode.removeChild(sandbox);
    }
    btnPrint.disabled = false;
    btnPrint.innerHTML = originalBtnHtml;
    isGeneratingPdf = false;
  }
}

btnPrint.addEventListener('click', (e) => {
  // スマホ・タブレット・アプリ内ブラウザ、または PC での Shift+クリック時は直接PDFダウンロード
  if (e.shiftKey || shouldUseDirectPdfDownload()) {
    exportDirectPdf();
    return;
  }
  try {
    window.print();
  } catch (err) {
    exportDirectPdf();
  }
});

// ショートカットキー対応 (エディタ表示中のみ Ctrl+P で出力)
window.addEventListener('keydown', (e) => {
  if (document.documentElement.classList.contains('route-app') && (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
    e.preventDefault();
    if (shouldUseDirectPdfDownload()) {
      exportDirectPdf();
    } else {
      window.print();
    }
  }
});

// --- URLハッシュによるビュー切り替え（#lp-view ⇔ #app） ---
function isAppRoute() {
  const h = window.location.hash;
  return h === '#app' || h.startsWith('#app');
}

function syncRouteView() {
  if (isAppRoute()) {
    document.documentElement.className = 'route-app';
    requestAnimationFrame(() => {
      updatePreviewScale();
    });
  } else {
    document.documentElement.className = 'route-lp';
    window.scrollTo(0, 0);
  }
}

window.addEventListener('hashchange', syncRouteView);
window.addEventListener('popstate', syncRouteView);

// LP 内の「今すぐ使ってみる」ボタン群 → #app へ切り替え
document.querySelectorAll('.js-open-app').forEach((btn) => {
  btn.addEventListener('click', () => {
    window.location.hash = '#app';
    syncRouteView();
  });
});

// LP 内のセクションスクロールリンク（URLハッシュを汚さずスムーズ移動）
document.querySelectorAll('[data-scroll-target]').forEach((btn) => {
  btn.addEventListener('click', () => {
    const targetId = btn.getAttribute('data-scroll-target');
    const el = document.getElementById(targetId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  });
});

// エディタヘッダーの「❓ 使い方」ボタン → LP画面（ハッシュなし）へ戻る
const btnOpenLp = document.getElementById('btn-open-lp');
if (btnOpenLp) {
  btnOpenLp.addEventListener('click', () => {
    window.location.hash = '';
    if (window.history && window.history.replaceState) {
      window.history.replaceState(null, document.title, window.location.pathname + window.location.search);
    }
    syncRouteView();
  });
}

// --- 12. 左右ペインのスプリッター（幅リサイズ）＆ プレビュー自動フィット縮小 ---
let isResizing = false;
const A4_BASE_WIDTH_PX = 210 * (96 / 25.4); // 210mm ≒ 793.7px

/**
 * 右ペイン（スマホ時は画面全幅）の横幅が A4 用紙幅（210mm + 余白）より狭い場合、
 * 用紙が見切れないよう CSS 変数 --preview-zoom で自動的に縮小フィットさせる
 * （@media print 時は CSS 側で zoom: 1 !important により必ず等倍 100% 出力）
 */
function updatePreviewScale() {
  if (!previewScrollWrapper || !previewPage) return;
  if (previewScrollWrapper.clientWidth === 0) return; // LP表示中（非表示状態）はスキップ
  const isMobile = window.matchMedia && window.matchMedia('(max-width: 768px)').matches;
  const horizontalPadding = isMobile ? 20 : 32; // スマホ時は左右10px余白で画面全幅基準に大きく表示
  const availableWidth = Math.max(160, previewScrollWrapper.clientWidth - horizontalPadding);
  const scale = availableWidth < A4_BASE_WIDTH_PX ? (availableWidth / A4_BASE_WIDTH_PX) : 1;

  previewPage.style.setProperty('--preview-zoom', scale.toFixed(4));
  if (zoomStatus) {
    zoomStatus.textContent = scale < 0.995
      ? `🔍 表示 ${Math.round(scale * 100)}% (自動フィット)`
      : '🔍 表示 100%';
  }
}

// スマホ専用クイック移動ボタン（✏️ 入力欄へ / 📄 プレビューを見る）
const btnJumpEditor = document.getElementById('btn-jump-editor');
const btnJumpPreview = document.getElementById('btn-jump-preview');
const editorSection = document.getElementById('editor-section');
const previewSection = document.getElementById('preview-section');

if (btnJumpEditor && editorSection) {
  btnJumpEditor.addEventListener('click', () => {
    btnJumpEditor.classList.add('active');
    if (btnJumpPreview) btnJumpPreview.classList.remove('active');
    editorSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

if (btnJumpPreview && previewSection) {
  btnJumpPreview.addEventListener('click', () => {
    btnJumpPreview.classList.add('active');
    if (btnJumpEditor) btnJumpEditor.classList.remove('active');
    previewSection.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
}

if (window.ResizeObserver && previewScrollWrapper) {
  const ro = new ResizeObserver(() => {
    updatePreviewScale();
  });
  ro.observe(previewScrollWrapper);
} else {
  window.addEventListener('resize', updatePreviewScale);
}

resizer.addEventListener('mousedown', () => {
  isResizing = true;
  resizer.classList.add('dragging');
  document.body.style.cursor = 'col-resize';
});

document.addEventListener('mousemove', (e) => {
  if (!isResizing) return;
  const containerWidth = document.querySelector('.app-body').offsetWidth;
  const newLeftWidth = e.clientX;
  if (newLeftWidth >= 240 && containerWidth - newLeftWidth >= 240) {
    const pct = ((newLeftWidth / containerWidth) * 100).toFixed(2);
    editorPane.style.width = `${pct}%`;
    updatePreviewScale();
  }
});

document.addEventListener('mouseup', () => {
  if (isResizing) {
    isResizing = false;
    resizer.classList.remove('dragging');
    document.body.style.cursor = 'default';
  }
});

// --- 13. アプリ初期化 ---
async function initApp() {
  initInAppBrowserNotice();
  setupMarked();
  updatePreviewScale();

  // テーマの復元
  const savedTheme = localStorage.getItem('markpdf_theme') || 'business';
  themeSelect.value = savedTheme;
  previewPage.className = `a4-page theme-${savedTheme}`;

  // IndexedDB の初期化と既存画像の読み込み
  try {
    await initDB();
    const storedImages = await getAllImagesFromDB();
    Object.assign(imageCache, storedImages);
  } catch (err) {
    console.error('IndexedDB load error:', err);
  }

  // 初回アクセス時またはコンテンツ保存なしの場合：サンプルチャートと初期レポートを自動投入
  const savedContent = localStorage.getItem('markpdf_content');
  if (!savedContent || savedContent.trim().length === 0) {
    const sampleChartData = generateSampleChartDataUrl();
    imageCache['sample_chart_1'] = {
      id: 'sample_chart_1',
      dataUrl: sampleChartData,
      name: '四半期推移グラフ.png'
    };
    await saveImageToDB('sample_chart_1', sampleChartData, '四半期推移グラフ.png');
    editor.value = INITIAL_SAMPLE_MARKDOWN;
  } else {
    editor.value = savedContent;
  }

  updateImageTray();
  renderMarkdown();
  syncRouteView();
}

window.addEventListener('DOMContentLoaded', initApp);
