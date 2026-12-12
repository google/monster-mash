// Standard views of the inflated model (Side / Front / Back / Top).
// Only changes the camera (MainWindow::setViewPreset), never the mesh.
// The sign of the horizontal angle (which side is "left"/"right") depends on
// the engine's camera convention and must be confirmed on the first run;
// swap the data-hor values in myshell.html if they turn out reversed.
(function() {
  $('.dropdownViewPreset').click(function(e) {
    e.preventDefault();
    if (typeof Module === 'undefined' || !Module._setViewPreset) return;
    if (Module._getManipulationMode() < 2) return; // needs the inflated model
    Module._setViewPreset(parseFloat($(this).data('hor')), parseFloat($(this).data('ver')));
    $('#viewPresetLabel').text($(this).data('name'));
  });
})();
