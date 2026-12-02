chrome.action.onClicked.addListener((tab) => {
  if (!tab.id || tab.url.startsWith("chrome://")) return;

  chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: toggleAOWCPanel
  });
});

function toggleAOWCPanel() {
  const PANEL_ID = "aowc-floating-panel";
  const existingPanel = document.getElementById(PANEL_ID);

  // 이미 열려있으면 패널 닫기
  if (existingPanel) {
    existingPanel.remove();
    return;
  }

  // 상태 관리 객체
  window.__aowcState = window.__aowcState || {
    editText: false,
    forceCopy: false,
    moveObj: false,
    hideObj: false
  };

  // 1. 플로팅 UI 생성 (우측 상단 고정)
  const panel = document.createElement("div");
  panel.id = PANEL_ID;
  Object.assign(panel.style, {
    position: "fixed",
    top: "16px",
    right: "16px",
    width: "230px",
    backgroundColor: "#1e1e2e",
    color: "#cdd6f4",
    borderRadius: "12px",
    padding: "14px",
    boxShadow: "0 10px 25px rgba(0,0,0,0.4)",
    zIndex: "2147483647",
    fontFamily: "system-ui, -apple-system, sans-serif",
    fontSize: "13px",
    border: "1px solid #313244",
    userSelect: "none"
  });

  panel.innerHTML = `
    <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:12px; border-bottom:1px solid #313244; padding-bottom:8px;">
      <strong style="color:#89b4fa; font-size:14px;">AOWC Console</strong>
      <span id="aowc-close" style="cursor:pointer; color:#f38ba8; font-weight:bold; padding:0 4px;">X</span>
    </div>
    <div style="display:flex; flex-direction:column; gap:8px;">
      <button id="btn-edit" class="aowc-btn">텍스트 수정: OFF</button>
      <button id="btn-copy" class="aowc-btn">강제 복사/우클릭: OFF</button>
      <button id="btn-move" class="aowc-btn">객체 이동(드래그): OFF</button>
      <button id="btn-hide" class="aowc-btn">클릭 요소 숨기기: OFF</button>
      <button id="btn-reset" class="aowc-btn" style="margin-top:4px; background:#45475a; color:#f9e2af;">페이지 새로고침</button>
    </div>
  `;

  document.body.appendChild(panel);

  // 버튼 공통 스타일 적용
  const styleBtn = (btn, isActive) => {
    Object.assign(btn.style, {
      padding: "8px 10px",
      borderRadius: "6px",
      border: "none",
      backgroundColor: isActive ? "#a6e3a1" : "#313244",
      color: isActive ? "#11111b" : "#cdd6f4",
      fontWeight: isActive ? "bold" : "normal",
      cursor: "pointer",
      textAlign: "left",
      transition: "0.15s"
    });
  };

  const btnEdit = panel.querySelector("#btn-edit");
  const btnCopy = panel.querySelector("#btn-copy");
  const btnMove = panel.querySelector("#btn-move");
  const btnHide = panel.querySelector("#btn-hide");
  const btnReset = panel.querySelector("#btn-reset");

  [btnEdit, btnCopy, btnMove, btnHide].forEach((b) => styleBtn(b, false));
  styleBtn(btnReset, false);
  btnReset.style.backgroundColor = "#45475a";
  btnReset.style.textAlign = "center";

  // 닫기 버튼
  panel.querySelector("#aowc-close").onclick = () => panel.remove();

  // [기능 1] 텍스트 수정 (designMode)
  btnEdit.onclick = () => {
    window.__aowcState.editText = !window.__aowcState.editText;
    const active = window.__aowcState.editText;
    document.designMode = active ? "on" : "off";
    btnEdit.textContent = `텍스트 수정: ${active ? "ON" : "OFF"}`;
    styleBtn(btnEdit, active);
  };

  // [기능 2] 강제 복사 및 우클릭 해제
  const forceEnableEvents = (e) => {
    if (window.__aowcState.forceCopy) e.stopPropagation();
  };
  btnCopy.onclick = () => {
    window.__aowcState.forceCopy = !window.__aowcState.forceCopy;
    const active = window.__aowcState.forceCopy;
    btnCopy.textContent = `강제 복사/우클릭: ${active ? "ON" : "OFF"}`;
    styleBtn(btnCopy, active);

    if (active) {
      const style = document.createElement("style");
      style.id = "aowc-force-copy-style";
      style.innerHTML = `* { user-select: text !important; -webkit-user-select: text !important; }`;
      document.head.appendChild(style);

      ["copy", "cut", "paste", "contextmenu", "selectstart", "dragstart"].forEach((evt) => {
        document.addEventListener(evt, forceEnableEvents, true);
      });
    } else {
      document.getElementById("aowc-force-copy-style")?.remove();
    }
  };

  // [기능 3] 객체 이동 (마우스로 요소 드래그)
  let dragTarget = null;
  let startX = 0, startY = 0, origX = 0, origY = 0;

  const onMouseDown = (e) => {
    if (!window.__aowcState.moveObj || panel.contains(e.target)) return;
    e.preventDefault();
    dragTarget = e.target;
    startX = e.clientX;
    startY = e.clientY;

    const transform = window.getComputedStyle(dragTarget).transform;
    if (transform && transform !== "none") {
      const matrix = new DOMMatrix(transform);
      origX = matrix.m41;
      origY = matrix.m42;
    } else {
      origX = 0;
      origY = 0;
    }
    dragTarget.style.outline = "2px dashed #f38ba8";
  };

  const onMouseMove = (e) => {
    if (!dragTarget) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    dragTarget.style.transform = `translate(${origX + dx}px, ${origY + dy}px)`;
  };

  const onMouseUp = () => {
    if (dragTarget) {
      dragTarget.style.outline = "";
      dragTarget = null;
    }
  };

  btnMove.onclick = () => {
    window.__aowcState.moveObj = !window.__aowcState.moveObj;
    const active = window.__aowcState.moveObj;
    btnMove.textContent = `객체 이동(드래그): ${active ? "ON" : "OFF"}`;
    styleBtn(btnMove, active);

    if (active) {
      document.addEventListener("mousedown", onMouseDown, true);
      document.addEventListener("mousemove", onMouseMove, true);
      document.addEventListener("mouseup", onMouseUp, true);
    } else {
      document.removeEventListener("mousedown", onMouseDown, true);
      document.removeEventListener("mousemove", onMouseMove, true);
      document.removeEventListener("mouseup", onMouseUp, true);
    }
  };

  // [기능 4] 클릭 요소 숨기기 (방해되는 팝업/배너 제거용)
  const onHideClick = (e) => {
    if (!window.__aowcState.hideObj || panel.contains(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
    e.target.style.display = "none";
  };

  btnHide.onclick = () => {
    window.__aowcState.hideObj = !window.__aowcState.hideObj;
    const active = window.__aowcState.hideObj;
    btnHide.textContent = `클릭 요소 숨기기: ${active ? "ON" : "OFF"}`;
    styleBtn(btnHide, active);

    if (active) {
      document.addEventListener("click", onHideClick, true);
    } else {
      document.removeEventListener("click", onHideClick, true);
    }
  };

  // [기능 5] 초기화
  btnReset.onclick = () => location.reload();
}
