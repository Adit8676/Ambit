const stories = document.querySelector('#testimonials');
const track = stories.querySelector('#stories-track');
const slides = [...track.children];
const dots = [...stories.querySelectorAll('[data-story-index]')];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let currentStory = 0;
let playing = !reducedMotion.matches;
let timer;
function showStory(index) {
  currentStory = (index + slides.length) % slides.length;
  track.style.transform = 'translateX(-' + currentStory * 100 + '%)';
  slides.forEach((slide, i) => slide.setAttribute('aria-hidden', String(i !== currentStory)));
  dots.forEach((dot, i) => dot.setAttribute('aria-pressed', String(i === currentStory)));
}
function scheduleStory() {
  clearInterval(timer);
  if (playing && !stories.matches(':hover, :focus-within')) timer = setInterval(() => {
    if (!stories.closest('[hidden]') && !document.hidden) showStory(currentStory + 1);
  }, 5000);
}
stories.addEventListener('click', event => {
  const control = event.target.closest('button');
  if (!control) return;
  playing = false;
  if (control.dataset.storyStep) showStory(currentStory + Number(control.dataset.storyStep));
  else if (control.dataset.storyIndex !== undefined) showStory(Number(control.dataset.storyIndex));
  scheduleStory();
});
for (const event of ['mouseenter', 'mouseleave', 'focusin', 'focusout']) {
  stories.addEventListener(event, () => setTimeout(scheduleStory, 0));
}
reducedMotion.addEventListener('change', event => { if (event.matches) playing = false; scheduleStory(); });
scheduleStory();


