import { useGSAP } from '@gsap/react'
import gsap from 'gsap'

gsap.registerPlugin(useGSAP)
// Background tabs must not come back to half-finished screens
gsap.ticker.lagSmoothing(0)

/**
 * Staggered fade-up for every [data-reveal] inside `scope`.
 * - fromTo + clearProps (never gsap.from: StrictMode double-run can leave items invisible)
 * - runs once per mount (no callback deps), skipped entirely for reduced motion
 * - content is fully visible if JS/animation never runs (no CSS opacity:0)
 */
export function useReveal(scope, deps = []) {
  useGSAP(
    () => {
      const mm = gsap.matchMedia()
      mm.add('(prefers-reduced-motion: no-preference)', () => {
        const items = gsap.utils.toArray('[data-reveal]', scope.current)
        if (!items.length) return
        gsap.fromTo(
          items,
          { opacity: 0, y: 18 },
          { opacity: 1, y: 0, duration: 0.8, ease: 'power3.out', stagger: 0.08, clearProps: 'transform,opacity' },
        )
      })
      return () => mm.revert()
    },
    { scope, dependencies: deps },
  )
}
