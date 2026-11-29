import rtlcss from 'postcss-rtlcss'

// One stylesheet for both directions: physical rules (left/right, margins…) are
// flipped under [dir="rtl"], so switching Arabic/English needs no second CSS file.
export default {
  plugins: [rtlcss({ mode: 'combined' })],
}
