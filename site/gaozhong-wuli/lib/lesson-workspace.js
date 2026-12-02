// Keep the lab outside #ui: the player clears that layer between steps.
(() => {
  const stage = document.getElementById('stage');
  const workspace = document.createElement('div');
  workspace.id = 'lesson-workspace';
  stage.before(workspace);
  const screen = document.createElement('div');
  screen.className = 'lesson-screen';
  workspace.append(screen);
  screen.append(stage, document.getElementById('ui'), document.getElementById('caption'));
})();
