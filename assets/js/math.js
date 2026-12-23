renderMathInElement(document.querySelector('.note-body'), {
  delimiters: [
    { left: '\\[', right: '\\]', display: true },
    { left: '\\(', right: '\\)', display: false }
  ],
  strict: false,
  throwOnError: false
});
