const GAS_EXEC_URL = "https://script.google.com/macros/s/AKfycbyvYIFf3FOEsAuQz4owSfPSyCwfZ2fVqyC-HyU-7cRQrMCKEnF04Nqc5xapMKxK44Zb/exec";

chrome.action.onClicked.addListener((tab) => {
  if (!tab.id || !tab.url || tab.url.startsWith("chrome://") || tab.url.startsWith("edge://")) return;

  // 메인 페이지 + 모든 iframe 내부에 동시 주입
  chrome.scripting.executeScript({
    target: { tabId: tab.id, allFrames: true },
    func: initAOWC
  });
});

// 서비스 워커에서 Apps Script 웹 앱(/exec)으로 AI 요청 전달
const CLIENT_SECRET_TOKEN = "^4zErz_Kg@ZGYb36Z2=v1G{h";

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.type === "AOWC_ASK_AI") {
    fetch(GAS_EXEC_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        token: CLIENT_SECRET_TOKEN,
        prompt: msg.prompt || "",
        systemInstruction: msg.systemInstruction || "간결하고 명확하게 한국어로 답변하세요."
      })
    })
      .then(async (res) => {
        const text = await res.text();
        try {
          return JSON.parse(text);
        } catch {
          return { error: "JSON 파싱 실패", raw: text };
        }
      })
      .then((data) => sendResponse({ ok: !data.error, data }))
      .catch((err) => sendResponse({ ok: false, error: err.message || String(err) }));

    return true;
  }
});

function initAOWC() {
  const isTopFrame = window === window.top;
  const PANEL_ID = "aowc-floating-panel";

  // 이미 열려있으면 패널 제거 (최상위 프레임 기준)
  if (isTopFrame) {
    const existingPanel = document.getElementById(PANEL_ID);
    if (existingPanel) {
      existingPanel.remove();
      return;
    }
  }

  // 모든 프레임(메인 + iframe)에 강제 복사 해제 함수 등록
  window.__aowcToggleCopy = (active) => {
    const copyEvents = ["copy", "cut", "paste", "contextmenu", "selectstart", "dragstart", "mousedown", "mouseup", "keydown"];

    if (!window.__aowcCopyHandler) {
      window.__aowcCopyHandler = (e) => {
        const panel = document.getElementById(PANEL_ID);
        if (panel && panel.contains(e.target)) return;
        e.stopImmediatePropagation();
      };
    }

    if (active) {
      // 1. CSS 강제 선택 허용
      if (!document.getElementById("aowc-force-copy-style")) {
        const style = document.createElement("style");
        style.id = "aowc-force-copy-style";
        style.innerHTML = `
          *, *::before, *::after {
            user-select: text !important;
            -webkit-user-select: text !important;
            -moz-user-select: text !important;
            -ms-user-select: text !important;
          }
        `;
        (document.head || document.documentElement).appendChild(style);
      }

      // 2. 인라인 이벤트 제거 및 투명 방해막(z-index 높은 빈 div) 관통
      document.querySelectorAll("*").forEach((el) => {
        el.oncopy = null;
        el.oncut = null;
        el.oncontextmenu = null;
        el.onselectstart = null;
        el.ondragstart = null;

        // 텍스트 없이 화면을 덮는 투명 오버레이 무력화
        const rect = el.getBoundingClientRect();
        const style = window.getComputedStyle(el);
        if (
          rect.width > 200 &&
          rect.height > 200 &&
          el.innerText.trim() === "" &&
          (style.position === "absolute" || style.position === "fixed") &&
          parseInt(style.zIndex || "0", 10) > 0
        ) {
          el.style.pointerEvents = "none";
        }
      });

      document.oncontextmenu = null;
      document.onselectstart = null;
      window.oncontextmenu = null;

      // 3. 캡처링 단계에서 모든 차단 이벤트 가로채기
      copyEvents.forEach((evt) => {
        window.addEventListener(evt, window.__aowcCopyHandler, true);
        document.addEventListener(evt, window.__aowcCopyHandler, true);
      });
    } else {
      document.getElementById("aowc-force-copy-style")?.remove();
      copyEvents.forEach((evt) => {
        window.removeEventListener(evt, window.__aowcCopyHandler, true);
        document.removeEventListener(evt, window.__aowcCopyHandler, true);
      });
    }
  };

  // iframe 내부라면 UI 패널을 중복으로 그리지 않고 종료
  if (!isTopFrame) return;

  window.__aowcState = {
    editText: false,
    forceCopy: false,
    moveObj: false,
    hideObj: false
  };

  // 플로팅 UI 생성
  const panel = document.createElement("div");
  panel.id = PANEL_ID;
  Object.assign(panel.style, {
    position: "fixed",
    top: "16px",
    right: "16px",
    width: "250px",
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
    <div style="margin-top:12px; padding-top:10px; border-top:1px solid #313244; display:flex; flex-direction:column; gap:6px;">
      <div style="display:flex; justify-content:space-between; align-items:center;">
        <span style="color:#89b4fa; font-weight:bold; font-size:12px;">AI 텍스트 (Flash Lite)</span>
        <button id="btn-grab-sel" style="padding:2px 6px; font-size:11px; border-radius:4px; border:none; background:#313244; color:#cdd6f4; cursor:pointer;">선택글 넣기</button>
      </div>
      <textarea id="aowc-ai-input" rows="3" placeholder="질문이나 요약할 텍스트 입력..." style="width:100%; box-sizing:border-box; border-radius:6px; border:1px solid #45475a; background:#181825; color:#cdd6f4; padding:6px; font-size:12px; resize:vertical;"></textarea>
      <button id="btn-ai-send" style="padding:7px 10px; border-radius:6px; border:none; background:#89b4fa; color:#11111b; font-weight:bold; cursor:pointer;">AI 전송</button>
      <div id="aowc-ai-output" style="min-height:42px; max-height:160px; overflow-y:auto; background:#181825; border:1px solid #313244; border-radius:6px; padding:6px; font-size:12px; white-space:pre-wrap; user-select:text;">대기 중...</div>
    </div>
  `;

  document.body.appendChild(panel);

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

  panel.querySelector("#aowc-close").onclick = () => panel.remove();

  // [기능 1] 텍스트 수정
  btnEdit.onclick = () => {
    window.__aowcState.editText = !window.__aowcState.editText;
    const active = window.__aowcState.editText;
    document.designMode = active ? "on" : "off";
    btnEdit.textContent = `텍스트 수정: ${active ? "ON" : "OFF"}`;
    styleBtn(btnEdit, active);
  };

  // [기능 2] 강제 복사 (메인 + 모든 하위 iframe 동시 실행)
  btnCopy.onclick = () => {
    window.__aowcState.forceCopy = !window.__aowcState.forceCopy;
    const active = window.__aowcState.forceCopy;
    btnCopy.textContent = `강제 복사/우클릭: ${active ? "ON" : "OFF"}`;
    styleBtn(btnCopy, active);

    window.__aowcToggleCopy(active);
    document.querySelectorAll("iframe").forEach((iframe) => {
      try {
        iframe.contentWindow.__aowcToggleCopy?.(active);
      } catch (e) {}
    });
  };

  // [기능 3] 객체 이동
  let dragTarget = null;
  let startX = 0, startY = 0, origX = 0, origY = 0;

  const onMouseDown = (e) => {
    if (!window.__aowcState.moveObj || panel.contains(e.target)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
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
      window.addEventListener("mousedown", onMouseDown, true);
      window.addEventListener("mousemove", onMouseMove, true);
      window.addEventListener("mouseup", onMouseUp, true);
    } else {
      window.removeEventListener("mousedown", onMouseDown, true);
      window.removeEventListener("mousemove", onMouseMove, true);
      window.removeEventListener("mouseup", onMouseUp, true);
    }
  };

  // [기능 4] 클릭 요소 숨기기
  let hoveredEl = null;

  const onHideHover = (e) => {
    if (!window.__aowcState.hideObj || panel.contains(e.target)) return;
    if (hoveredEl && hoveredEl !== e.target) {
      hoveredEl.style.outline = "";
    }
    hoveredEl = e.target;
    hoveredEl.style.outline = "2px solid #f38ba8";
  };

  const onHideMouseDown = (e) => {
    if (!window.__aowcState.hideObj || panel.contains(e.target)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    const target = e.target;
    target.style.outline = "";
    target.style.setProperty("display", "none", "important");
    hoveredEl = null;
  };

  const blockClick = (e) => {
    if (!window.__aowcState.hideObj || panel.contains(e.target)) return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };

  btnHide.onclick = () => {
    window.__aowcState.hideObj = !window.__aowcState.hideObj;
    const active = window.__aowcState.hideObj;
    btnHide.textContent = `클릭 요소 숨기기: ${active ? "ON" : "OFF"}`;
    styleBtn(btnHide, active);

    if (active) {
      window.addEventListener("mouseover", onHideHover, true);
      window.addEventListener("mousedown", onHideMouseDown, true);
      window.addEventListener("click", blockClick, true);
    } else {
      if (hoveredEl) hoveredEl.style.outline = "";
      window.removeEventListener("mouseover", onHideHover, true);
      window.removeEventListener("mousedown", onHideMouseDown, true);
      window.removeEventListener("click", blockClick, true);
    }
  };

  // [기능 5] 초기화
  btnReset.onclick = () => location.reload();

  // [기능 6] AI 텍스트 호출 (Apps Script /exec 경유)
  const aiInput = panel.querySelector("#aowc-ai-input");
  const aiOutput = panel.querySelector("#aowc-ai-output");
  const btnGrabSel = panel.querySelector("#btn-grab-sel");
  const btnAiSend = panel.querySelector("#btn-ai-send");

  // 패널 내 입력창에서 페이지 단축키/이벤트 간섭 방지
  ["keydown", "keyup", "keypress", "mousedown", "click"].forEach((evt) => {
    aiInput.addEventListener(evt, (e) => e.stopPropagation());
  });

  btnGrabSel.onclick = () => {
    const sel = window.getSelection ? window.getSelection().toString().trim() : "";
    if (sel) {
      aiInput.value = sel;
    } else {
      aiOutput.textContent = "선택된 텍스트가 없습니다.";
    }
  };

  btnAiSend.onclick = () => {
    const prompt = aiInput.value.trim();
    if (!prompt) {
      aiOutput.textContent = "내용을 입력하거나 선택글을 넣어주세요.";
      return;
    }

    btnAiSend.disabled = true;
    btnAiSend.textContent = "요청 중...";
    aiOutput.textContent = "응답 기다리는 중...";

    chrome.runtime.sendMessage(
      {
        type: "AOWC_ASK_AI",
        prompt
      },
      (res) => {
        btnAiSend.disabled = false;
        btnAiSend.textContent = "AI 전송";

        if (chrome.runtime.lastError) {
          aiOutput.textContent = "확장 메시지 오류: " + chrome.runtime.lastError.message;
          return;
        }
        if (!res || !res.ok) {
          aiOutput.textContent = "오류: " + (res?.error || res?.data?.error || "알 수 없는 오류");
          return;
        }
        aiOutput.textContent = res.data.text || "(빈 응답)";
      }
    );
  };
}
