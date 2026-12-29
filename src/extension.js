"use strict";
const vscode = require("vscode");
const { open, languages } = require("./languages");
const tr = vscode.env.language.startsWith("tr");
const t = (en, turkish) => (tr ? turkish : en);
const time = t("Time", "Zaman"),
  space = t("Space", "Bellek");
const idle = t(
  "Place the cursor inside a supported function.",
  "İmleci desteklenen bir fonksiyonun içine getir.",
);
const caveat = t(
  "Estimate for one input size n. Space includes output and counts potential growth. ? means unresolved.",
  "Tek bir n girdi boyutu için tahmin. Bellek çıktıyı ve olası büyümeyi içerir. ? belirsiz sonucu gösterir.",
);
const { timeLabel } = require("./calls");
const { render } = require("./panel");
const { randomBytes } = require("node:crypto");
function activate(context) {
  const bar = vscode.window.createStatusBarItem(
    vscode.StatusBarAlignment.Right,
    90,
  );
  bar.command = "orderpeek.show";
  bar.name = "OrderPeek";
  const inline = vscode.window.createTextEditorDecorationType({
    after: {
      margin: "0 0 0 2em",
      color: new vscode.ThemeColor("editorCodeLens.foreground"),
    },
  });
  let panel, previous, file, doc, version, timer, lastHtml;
  let practice = false,
    nonce;
  let current;
  let sequence = 0;
  async function update(editor = vscode.window.activeTextEditor) {
    clearTimeout(timer);
    const ticket = ++sequence;
    if (
      previous &&
      previous !== editor &&
      vscode.window.visibleTextEditors.includes(previous)
    )
      previous.setDecorations(inline, []);
    previous = editor;
    let r,
      message = idle;
    const d = editor?.document;
    const supported =
      d &&
      [
        ...languages,
        "javascript",
        "typescript",
        "javascriptreact",
        "typescriptreact",
      ].includes(d.languageId);
    if (supported) {
      if (d.offsetAt(d.lineAt(d.lineCount - 1).range.end) > 300000) {
        message = t(
          "File exceeds 300,000 characters.",
          "Dosya 300.000 karakteri aşıyor.",
        );
      } else {
        try {
          if (doc !== d || version !== d.version) {
            const stamp = d.version;
            const next = await open(d.getText(), d.languageId);
            if (ticket !== sequence || d.isClosed || stamp !== d.version) {
              next.dispose();
              return;
            }
            file?.dispose();
            file = next;
            doc = d;
            version = stamp;
          }
          r = file.at(d.offsetAt(editor.selection.active), tr);
        } catch {
          message = t("Analysis unavailable", "Analiz yapılamadı");
        }
      }
    } else {
      file?.dispose();
      doc = file = undefined;
    }
    current = r;
    if (practice && r) {
      bar.text = "$(book) OrderPeek";
      bar.tooltip = t("Practice mode", "Alıştırma modu");
      bar.show();
      editor.setDecorations(inline, []);
    } else if (r) {
      const summary =
        time + " " + timeLabel(r, tr, true) + "   ·   " + space + " " + r.space;
      const tip = new vscode.MarkdownString();
      tip.appendText(
        r.name +
          "  ≈  " +
          time +
          " " +
          timeLabel(r, tr) +
          "   ·   " +
          space +
          " " +
          r.space +
          "\n\n" +
          r.notes.map((n) => "L" + (n.line + 1) + "   " + n.reason).join("\n") +
          "\n\n" +
          caveat,
      );
      bar.text = "$(pulse) ≈ " + summary;
      bar.tooltip = tip;
      bar.show();
      const enabled = vscode.workspace
        .getConfiguration("orderpeek", d.uri)
        .get("inline");
      editor.setDecorations(
        inline,
        enabled
          ? [
              {
                range: d.lineAt(r.line).range,
                hoverMessage: tip,
                renderOptions: { after: { contentText: "≈ " + summary } },
              },
            ]
          : [],
      );
    } else {
      bar.hide();
      if (editor) editor.setDecorations(inline, []);
    }
    if (panel) {
      const html = render(r, message, tr, practice, nonce);
      if (lastHtml !== html) panel.webview.html = lastHtml = html;
    }
  }
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(() => update(), 150);
  }
  context.subscriptions.push(
    bar,
    inline,
    {
      dispose() {
        clearTimeout(timer);
        sequence++;
        file?.dispose();
        panel?.dispose();
      },
    },
    vscode.window.onDidChangeActiveTextEditor((e) => {
      if (e || !panel) update(e);
    }),
    vscode.window.onDidChangeTextEditorSelection((e) => {
      if (e.textEditor === vscode.window.activeTextEditor) schedule();
    }),
    vscode.workspace.onDidChangeTextDocument((e) => {
      if (e.document === vscode.window.activeTextEditor?.document) schedule();
    }),
    vscode.workspace.onDidChangeConfiguration(schedule),
    vscode.commands.registerCommand("orderpeek.practice", async () => {
      practice = !practice;
      await vscode.commands.executeCommand("orderpeek.show");
    }),
    vscode.commands.registerCommand("orderpeek.show", async () => {
      const editor = vscode.window.activeTextEditor || previous;
      if (!panel) {
        nonce = randomBytes(18).toString("hex");
        panel = vscode.window.createWebviewPanel(
          "orderpeek",
          "OrderPeek",
          { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true },
          { enableScripts: true, localResourceRoots: [] },
        );
        panel.onDidDispose(() => {
          panel = lastHtml = undefined;
          practice = false;
          schedule();
        });
      } else panel.reveal(undefined, true);
      await update(editor);
    }),
  );
  update();
  return { estimate: () => current };
}
module.exports = { activate };
