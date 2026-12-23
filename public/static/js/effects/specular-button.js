// ============================================================
// SPECULAR SUBMIT BUTTON
// ============================================================

(() => {
  const pointerHandlers = new Set();
  let pointerListenerAttached = false;

  const dispatchPointerMove = (event) => {
    pointerHandlers.forEach((handler) => handler(event));
  };

  const registerPointerHandler = (handler) => {
    pointerHandlers.add(handler);
    if (pointerListenerAttached) return;

    window.addEventListener('pointermove', dispatchPointerMove, { passive: true });
    pointerListenerAttached = true;
  };

  const unregisterPointerHandler = (handler) => {
    pointerHandlers.delete(handler);
    if (pointerHandlers.size || !pointerListenerAttached) return;

    window.removeEventListener('pointermove', dispatchPointerMove);
    pointerListenerAttached = false;
  };

  document.addEventListener('DOMContentLoaded', () => {

  const specularButtons =
    document.querySelectorAll(
      '.specular-submit'
    );


  if (!specularButtons.length) {
    return;
  }


  import('https://esm.sh/ogl@1.0.11')
    .then(
      ({
        Renderer,
        Program,
        Mesh,
        Triangle,
        Color
      }) => {


        specularButtons.forEach((btn) => {

          const fx =
            btn.querySelector(
              '.specular-submit__fx'
            );


          if (!fx) return;


          const dpr =
            Math.min(window.devicePixelRatio || 1, 1.5);


          // ==================================================
          // SHADERS
          // ==================================================

          const VERT = `#version 300 es

            in vec2 position;

            void main() {
              gl_Position =
                vec4(position, 0.0, 1.0);
            }

          `;


          const FRAG = `#version 300 es

            precision highp float;

            uniform vec2 uCenter;
            uniform vec2 uHalfSize;
            uniform float uRadius;
            uniform float uAngle;
            uniform float uPx;

            uniform vec3 uLineColor;
            uniform vec3 uBaseColor;

            uniform float uIntensity;
            uniform float uShineSize;
            uniform float uShineFade;

            uniform float uThickness;
            uniform float uBaseWidth;

            out vec4 fragColor;


            float sdRoundedRect(
              vec2 p,
              vec2 b,
              float r
            ) {

              vec2 q =
                abs(p) - b + r;

              return
                length(max(q, 0.0))
                +
                min(
                  max(q.x, q.y),
                  0.0
                )
                -
                r;
            }


            float shapeSDF(vec2 p) {

              return sdRoundedRect(
                p,
                uHalfSize,
                uRadius
              );

            }


            float gaussianLine(
              float d,
              float sigma
            ) {

              float x =
                d /
                (sigma + 1e-6);


              float k =
                mix(
                  1.0,
                  1.6,
                  smoothstep(
                    0.0,
                    1.5,
                    x
                  )
                );


              return exp(
                -k * x * x
              );

            }


            void main() {

              vec2 p =
                gl_FragCoord.xy -
                uCenter;


              float d =
                shapeSDF(p);


              vec2 L =
                vec2(
                  cos(uAngle),
                  sin(uAngle)
                );


              float base =
                (
                  1.0 -
                  smoothstep(
                    0.0,
                    uBaseWidth,
                    abs(d)
                  )
                )
                *
                0.45;


              vec2 nEll =
                normalize(
                  p /
                  (uHalfSize * uHalfSize)
                  +
                  1e-6
                );


              float phi =
                acos(
                  clamp(
                    abs(
                      dot(nEll, L)
                    ),
                    0.0,
                    1.0
                  )
                );


              float rim =
                1.0 -
                smoothstep(
                  uShineSize -
                    uShineFade,

                  uShineSize +
                    uShineFade +
                    1e-4,

                  phi
                );


              float line =
                gaussianLine(
                  d,
                  uThickness
                );


              float edgeClamp =
                1.0 -
                smoothstep(
                  0.5 * uPx,
                  3.0 * uPx,
                  abs(d)
                );


              float hi =
                line *
                rim *
                edgeClamp *
                uIntensity;


              vec3 col =
                uBaseColor * base +
                uLineColor * hi;


              float a =
                clamp(
                  base + hi,
                  0.0,
                  1.0
                );


              fragColor =
                vec4(col, a);

            }

          `;


          // ==================================================
          // RENDERER
          // ==================================================

          const renderer =
            new Renderer({
              alpha: true,
              premultipliedAlpha: true,
              antialias: false,
              dpr
            });


          const gl =
            renderer.gl;


          gl.clearColor(
            0,
            0,
            0,
            0
          );


          gl.enable(
            gl.BLEND
          );


          gl.blendFunc(
            gl.ONE,
            gl.ONE_MINUS_SRC_ALPHA
          );


          const geometry =
            new Triangle(gl);


          if (geometry.attributes.uv) {

            delete geometry.attributes.uv;

          }


          const buttonStyles = getComputedStyle(btn);
          const lineColor =
            new Color(
              buttonStyles.getPropertyValue('--sb-line-color').trim() || '#ffffff'
            );


          const baseColor =
            new Color('#525252');


          // ==================================================
          // PROGRAM
          // ==================================================

          const program =
            new Program(
              gl,
              {
                vertex: VERT,

                fragment: FRAG,

                uniforms: {

                  uCenter: {
                    value: [0, 0]
                  },

                  uHalfSize: {
                    value: [1, 1]
                  },

                  uRadius: {
                    value: 18 * dpr
                  },

                  uAngle: {
                    value: 2.4
                  },

                  uPx: {
                    value: dpr
                  },

                  uLineColor: {
                    value: [
                      lineColor.r,
                      lineColor.g,
                      lineColor.b
                    ]
                  },

                  uBaseColor: {
                    value: [
                      baseColor.r,
                      baseColor.g,
                      baseColor.b
                    ]
                  },

                  uIntensity: {
                    value: 1
                  },

                  uShineSize: {
                    value:
                      (10 * Math.PI) /
                      180
                  },

                  uShineFade: {
                    value:
                      (34 * Math.PI) /
                      180
                  },

                  uThickness: {
                    value:
                      1.2 * dpr
                  },

                  uBaseWidth: {
                    value: dpr
                  }

                }

              }
            );


          const mesh =
            new Mesh(
              gl,
              {
                geometry,
                program
              }
            );


          fx.appendChild(
            gl.canvas
          );


          // ==================================================
          // DRAW ONLY WHEN THE BUTTON OR POINTER CHANGES
          // ==================================================

          let pointerAngle = null;
          let proximityT = 0.35;
          let rafId = 0;
          let buttonVisible =
            btn.getBoundingClientRect().bottom >= 0 &&
            btn.getBoundingClientRect().top <= window.innerHeight;

          const render = () => {
            rafId = 0;

            if (!buttonVisible || document.hidden) return;

            if (pointerAngle !== null) {
              program.uniforms.uAngle.value = pointerAngle;
            }

            program.uniforms.uIntensity.value = proximityT;
            renderer.render({ scene: mesh });
          };

          const scheduleRender = () => {
            if (rafId || !buttonVisible || document.hidden) return;
            rafId = requestAnimationFrame(render);
          };


          // ==================================================
          // RESIZE
          // ==================================================


          const resize = () => {

            const rect =
              btn.getBoundingClientRect();
            const fxRect =
              fx.getBoundingClientRect();
            const buttonStyle =
              window.getComputedStyle(btn);
            const radiusValue =
              parseFloat(buttonStyle.borderTopLeftRadius) || 0;
            const radius = buttonStyle.borderTopLeftRadius.includes('%')
              ? radiusValue / 100 * Math.min(rect.width, rect.height)
              : radiusValue;


            renderer.setSize(
              fxRect.width,
              fxRect.height
            );


            program.uniforms
              .uCenter.value = [
                (rect.left + rect.width / 2 - fxRect.left) * dpr,

                (fxRect.bottom - rect.top - rect.height / 2) * dpr
              ];


            program.uniforms
              .uHalfSize.value = [
                (
                  rect.width / 2
                ) * dpr,

                (
                  rect.height / 2
                ) * dpr
              ];

            program.uniforms
              .uRadius.value = Math.min(
                radius,
                rect.width / 2,
                rect.height / 2
              ) * dpr;

          };


          const resizeObserver =
            new ResizeObserver(
              () => {
                resize();
                scheduleRender();
              }
            );


          resizeObserver.observe(
            btn
          );


          resize();


          // ==================================================
          // POINTER
          // ==================================================

          const proximity = 250;


          const onPointerMove =
            (event) => {

              if (!buttonVisible || document.hidden) return;

              const rect =
                btn.getBoundingClientRect();


              const cx =
                rect.left +
                rect.width / 2;


              const cy =
                rect.top +
                rect.height / 2;


              const dx =
                Math.max(
                  rect.left -
                    event.clientX,

                  0,

                  event.clientX -
                    rect.right
                );


              const dy =
                Math.max(
                  rect.top -
                    event.clientY,

                  0,

                  event.clientY -
                    rect.bottom
                );


              const dist =
                Math.hypot(
                  dx,
                  dy
                );


              proximityT =
                0.35 + 0.65 * Math.max(
                  0,
                  Math.min(1, 1 - dist / proximity)
                );


              const px =
                event.clientX -
                cx;


              const py =
                event.clientY -
                cy;


              if (
                px !== 0 ||
                py !== 0
              ) {

                pointerAngle =
                  Math.atan2(
                    py,
                    px
                  );

              }

              scheduleRender();

            };


          registerPointerHandler(onPointerMove);


          const visibilityObserver =
            'IntersectionObserver' in window
              ? new IntersectionObserver(([entry]) => {
                  buttonVisible = entry.isIntersecting;
                  if (buttonVisible) {
                    scheduleRender();
                  } else if (rafId) {
                    cancelAnimationFrame(rafId);
                    rafId = 0;
                  }
                })
              : null;

          visibilityObserver?.observe(btn);

          const onVisibilityChange = () => {
            if (document.hidden && rafId) {
              cancelAnimationFrame(rafId);
              rafId = 0;
            } else {
              scheduleRender();
            }
          };

          document.addEventListener('visibilitychange', onVisibilityChange);

          window.addEventListener('beforeunload', () => {
            if (rafId) cancelAnimationFrame(rafId);
            resizeObserver.disconnect();
            visibilityObserver?.disconnect();
            unregisterPointerHandler(onPointerMove);
            document.removeEventListener('visibilitychange', onVisibilityChange);
            gl.getExtension('WEBGL_lose_context')?.loseContext();
          }, { once: true });

          scheduleRender();

        });

      }
    )
    .catch(() => {

    });

  });
})();
