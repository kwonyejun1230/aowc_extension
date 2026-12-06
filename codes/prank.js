const btnOk = document.getElementById("btn-ok");
const btnDetail = document.getElementById("btn-detail");
const titleText = document.getElementById("title-text");
const descText = document.getElementById("desc-text");
const policyBox = document.getElementById("policy-box");
const iconBox = document.getElementById("icon-box");
const statusIcon = document.getElementById("status-icon");

let clickCount = 0;

btnDetail.addEventListener("click", () => {
  policyBox.innerHTML = `
    <strong>세부 진단 로그</strong><br>
    • 기기 상태: 관리됨 (Enterprise Enrolled)<br>
    • 차단 사유: 허용되지 않은 사용자 프로필 감지<br>
    <span>확인 대기중...</span>
  `;
});

btnOk.addEventListener("click", () => {
  clickCount++;
  if (clickCount === 1) {
    btnOk.textContent = "확인";
    btnOk.disabled = true;
    btnDetail.style.display = "none";

    setTimeout(() => {
      titleText.textContent = "정책 수정됨";
      descText.textContent = "조직 관리자에 의해 기기 차단이 해제되었습니다.";
      policyBox.innerHTML = `정책 코드: <strong>DEVICE_USER_ALLOWLIST_UNLOCKED</strong><span>정상 사용 가능</span>`;

      // 초록색 전환 + 360도 회전 시작
      iconBox.classList.add("unlocked");

      // 반 바퀴(180도)쯤 돌아갔을 때 방패를 체크 표시로 교체
      setTimeout(() => {
        statusIcon.innerHTML = `<path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z"/>`;
      }, 250);

      btnOk.textContent = "닫기";
      btnOk.disabled = false;
    }, 1200);
  } else {
    window.close();
  }
});