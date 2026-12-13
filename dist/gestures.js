(()=>{
  function blockGameGesture(event) {
    const target = event.target
    if (!(target instanceof Element) || !event.cancelable) return
    if (target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"])')) return
    if (event.type === 'touchstart' && (!target.closest('#inflight') || target.closest('button,a,label,[data-action]'))) return
    event.preventDefault()
  }
  const gestures = ['selectstart','contextmenu','dragstart','touchstart']
  for (const type of gestures) document.addEventListener(type, blockGameGesture, {capture:true, passive:false})
})()
