// Symmetric drawing: UI side.
// Talks to the C++ module through the exported Module._setSymmetry* functions
// (see src/main.cpp). The strokes themselves are mirrored in C++ (see
// MainWindow::drawSegmentSymmetric).

(function() {
  var LABELS = ['Off', 'Vertical', 'Horizontal', 'Both axes'];
  var lastActiveMode = 1; // mode used when the main button switches symmetry on

  function pushAxisPosition() {
    Module._setSymmetryAxisPercent(
      parseInt($('#symmetryAxisX').val(), 10),
      parseInt($('#symmetryAxisY').val(), 10));
  }

  function setSymmetry(mode) {
    // always send the axis position too, so that C++ and the sliders agree
    pushAxisPosition();
    Module._setSymmetryMode(mode);
    $('.dropdownSymmetry').removeClass('active');
    $('.dropdownSymmetry[data-symmetry=' + mode + ']').addClass('active');
    $('#symmetryLabel').text(LABELS[mode]);
    $('#buttonSymmetry').toggleClass('active', mode !== 0);
    if (mode !== 0) lastActiveMode = mode;
  }

  $('#buttonSymmetry').click(function() {
    setSymmetry(Module._getSymmetryMode() === 0 ? lastActiveMode : 0);
  });

  $('.dropdownSymmetry').click(function(e) {
    e.preventDefault();
    setSymmetry(parseInt($(this).data('symmetry'), 10));
  });

  $('#symmetrySnap').change(function() {
    Module._setSymmetrySnap(this.checked);
  });

  $('#symmetryGuides').change(function() {
    Module._setSymmetryGuidesVisible(this.checked);
  });

  $('#symmetryAxisX, #symmetryAxisY').on('input change', function() {
    $('#symmetryAxisXLabel').text($('#symmetryAxisX').val());
    $('#symmetryAxisYLabel').text($('#symmetryAxisY').val());
    pushAxisPosition();
  });

  // "M" cycles through Off -> Vertical -> Horizontal -> Both axes
  $(window).keydown(function(e) {
    if (e.which !== 77 || e.ctrlKey || e.metaKey || e.altKey) return;
    if ($('div.modal').is(':visible')) return;
    if (Module._getManipulationMode() >= 2) return; // drawing modes only
    setSymmetry((Module._getSymmetryMode() + 1) % 4);
  });

  // symmetry only makes sense while drawing; disable the controls otherwise
  function updateAvailability() {
    var drawing = Module._getManipulationMode() < 2;
    $('.buttonsSymmetry button').prop('disabled', !drawing)
                                .toggleClass('disabled', !drawing);
  }
  $('.buttonMode').click(function() { setTimeout(updateAvailability, 150); });
})();
