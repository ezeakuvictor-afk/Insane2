// ---- Profile picture: players upload a photo, and their character is that photo in a circle. Saved in the player's own save. ----
function avatarHTML(px) {
  return G && G.pic ? `<img src="${G.pic}" style="width:${px}px;height:${px}px;border-radius:50%;object-fit:cover;border:2px solid #fff;box-shadow:0 0 0 1px rgba(0,0,0,.2);flex:none">` : `<span style="font-size:${Math.round(px * .7)}px">😎</span>`;
}
function picUploadHTML() {
  return `<input id="picIn" type="file" accept="image/*" hidden onchange="uploadPic(this)"><button class="alt" style="margin-top:8px" onclick="document.getElementById('picIn').click()">📷 ${G.pic ? "Change" : "Add"} profile picture</button>`;
}
function uploadPic(inp) {
  const file = inp.files && inp.files[0]; if (!file || !/^image\//.test(file.type)) return;
  const rd = new FileReader();
  rd.onload = () => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas"); c.width = c.height = 96; const s = Math.min(img.width, img.height);
      c.getContext("2d").drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, 96, 96);
      G.pic = c.toDataURL("image/jpeg", .82); save(); render();
    };
    img.onerror = () => alert("That picture couldn’t be read. Try another one.");
    img.src = rd.result;
  };
  rd.readAsDataURL(file); inp.value = "";
}
