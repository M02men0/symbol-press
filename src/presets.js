function functionPreset(expression, xMin, xMax, yMin, yMax, settings = {}) {
  return { expression, xMin, xMax, yMin, yMax, xLabel: 'x', yLabel: 'y', grid: true, ...settings };
}

const squareWave = { type: 'square-wave', amplitude: 1, period: 2 * Math.PI };

export const presetGroups = {
  diagram: {
    'Circuit symbols': {
      'NMOS transistor': String.raw`\begin{circuitikz}[line width=0.85pt]
  \node[nmos] (Q) at (0,0) {};
  \draw (Q.G) -- ++(-0.65,0) node[left] {$G$};
  \draw (Q.D) -- ++(0,0.55) node[above] {$D$};
  \draw (Q.S) -- ++(0,-0.55) node[below] {$S$};
  \node[right=0.4cm] at (Q) {$Q_1$};
\end{circuitikz}`,
      Resistor: String.raw`\begin{circuitikz}[american, line width=0.85pt]
  \draw (0,0) to[R, l=$R_1$, o-o] (3,0);
\end{circuitikz}`,
      'Op-amp': String.raw`\begin{circuitikz}[line width=0.85pt]
  \node[op amp] (A) at (0,0) {};
  \draw (A.+) -- ++(-0.55,0) node[left] {$V_+$};
  \draw (A.-) -- ++(-0.55,0) node[left] {$V_-$};
  \draw (A.out) -- ++(0.55,0) node[right] {$V_{out}$};
\end{circuitikz}`,
      Capacitor: String.raw`\begin{circuitikz}[line width=0.85pt]
  \draw (0,0) to[C, l=$C_1$, o-o] (2.8,0);
\end{circuitikz}`,
      Inductor: String.raw`\begin{circuitikz}[line width=0.85pt]
  \draw (0,0) to[L, l=$L_1$, o-o] (2.8,0);
\end{circuitikz}`,
      Diode: String.raw`\begin{circuitikz}[line width=0.85pt]
  \draw (0,0) to[D, l=$D_1$, o-o] (2.8,0);
\end{circuitikz}`,
      LED: String.raw`\begin{circuitikz}[line width=0.85pt]
  \draw (0,0) to[led, l_=$D_1$, o-o] (2.8,0);
\end{circuitikz}`,
      'NPN transistor': String.raw`\begin{circuitikz}[line width=0.85pt]
  \node[npn] (Q) at (0,0) {};
  \draw (Q.B) -- ++(-0.6,0) node[left] {$B$};
  \draw (Q.C) -- ++(0,0.5) node[above] {$C$};
  \draw (Q.E) -- ++(0,-0.5) node[below] {$E$};
\end{circuitikz}`,
      'PMOS transistor': String.raw`\begin{circuitikz}[line width=0.85pt]
  \node[pmos] (Q) at (0,0) {};
  \draw (Q.G) -- ++(-0.65,0) node[left] {$G$};
  \draw (Q.S) -- ++(0,0.55) node[above] {$S$};
  \draw (Q.D) -- ++(0,-0.55) node[below] {$D$};
\end{circuitikz}`,
    },
    Circuits: {
      'RC low-pass filter': String.raw`\begin{circuitikz}[american, line width=0.85pt]
  \draw (0,2) node[left] {$V_{in}$} to[R, l=$R$, o-] (2.6,2)
    to[short, *-o] (4.2,2) node[right] {$V_{out}$};
  \draw (2.6,2) to[C, l_=$C$] (2.6,0) node[ground]{};
\end{circuitikz}`,
      'RC high-pass filter': String.raw`\begin{circuitikz}[american, line width=0.85pt]
  \draw (0,2) node[left] {$V_{in}$} to[C, l=$C$, o-] (2.6,2)
    to[short, *-o] (4.2,2) node[right] {$V_{out}$};
  \draw (2.6,2) to[R, l_=$R$] (2.6,0) node[ground]{};
\end{circuitikz}`,
      'Inverting op-amp amplifier': String.raw`\begin{circuitikz}[american, line width=0.85pt]
  \node[op amp, noinv input down] (A) at (0,0) {};
  \draw (A.-) -- ++(-0.7,0) coordinate (sum)
    to[R, l_=$R_{in}$, *-o] ++(-2.4,0) node[left] {$V_{in}$};
  \draw (A.+) -- ++(-0.55,0) -- ++(0,-0.75) node[ground]{};
  \draw (A.out) -- ++(0.65,0) coordinate (out)
    to[short, *-o] ++(0.85,0) node[right] {$V_{out}$};
  \draw (sum) -- ++(0,1.3) coordinate (feedback)
    to[R, l=$R_f$] (out |- feedback) -- (out);
\end{circuitikz}`,
      'Voltage divider': String.raw`\begin{circuitikz}[american, line width=0.85pt]
  \draw (0,4) node[above] {$V_{in}$} to[R, l_=$R_1$, o-] (0,2)
    to[R, l_=$R_2$, *-] (0,0) node[ground]{};
  \draw (0,2) to[short, -o] (1.75,2) node[right] {$V_{out}$};
\end{circuitikz}`,
    },
    Diagrams: {
      'Block diagram': String.raw`\begin{tikzpicture}[>=Stealth, thick]
  \node[draw, rounded corners, minimum height=0.8cm] (A) {Input};
  \node[draw, rounded corners, minimum height=0.8cm, right=1.2cm of A] (B) {Output};
  \draw[->] (A) -- node[above] {$x(t)$} (B);
\end{tikzpicture}`,
    },
  },
  equation: {
    Math: {
      "Euler’s method": String.raw`y_{n+1} = y_n + h\,f(x_n,y_n)`,
      Matrix: String.raw`\begin{bmatrix} a & b \\ c & d \end{bmatrix}`,
      'Quadratic formula': String.raw`x = \frac{-b \pm \sqrt{b^2-4ac}}{2a}`,
      'Definite integral': String.raw`\int_0^1 x^2\,dx = \left[\frac{x^3}{3}\right]_0^1 = \frac{1}{3}`,
      'Taylor series': String.raw`f(x) = \sum_{n=0}^{\infty} \frac{f^{(n)}(a)}{n!}(x-a)^n`,
      'Euler’s identity': String.raw`e^{i\pi}+1=0`,
      'Newton–Raphson method': String.raw`x_{n+1} = x_n - \frac{f(x_n)}{f'(x_n)}`,
    },
    'Circuits and signals': {
      'MOSFET current': String.raw`I_D = \frac{1}{2}k_n(V_{GS}-V_{TN})^2(1+\lambda V_{DS})`,
      'Ohm’s law': String.raw`V = IR`,
      'Capacitor impedance': String.raw`Z_C = \frac{1}{j\omega C}`,
      'Laplace transform': String.raw`F(s) = \int_0^\infty f(t)e^{-st}\,dt`,
      'Fourier series': String.raw`f(t) = \frac{a_0}{2}+\sum_{n=1}^{\infty}\left[a_n\cos\left(\frac{n\pi x}{L}\right)+b_n\sin\left(\frac{n\pi x}{L}\right)\right]`,
      'Fourier coefficients': String.raw`\begin{aligned}
  a_n &= \frac{1}{L}\int_{-L}^{L} f(x)\cos\left(\frac{n\pi x}{L}\right)\,dx,\qquad n\ge0 \\
  b_n &= \frac{1}{L}\int_{-L}^{L} f(x)\sin\left(\frac{n\pi x}{L}\right)\,dx,\qquad n\ge1
\end{aligned}`,
      'Convolution integral': String.raw`(x*h)(t) = \int_{-\infty}^{\infty} x(\tau)\,h(t-\tau)\,d\tau`,
      'RC low-pass transfer function': String.raw`H(j\omega) = \frac{1}{1+j\omega RC},\qquad f_c = \frac{1}{2\pi RC}`,
    },
    Notation: {
      'Greek symbols': String.raw`\alpha\quad\beta\quad\lambda\quad\omega_0`,
    },
  },
  graph: {
    Functions: {
      'Function plot': functionPreset('x^2 - 2', -3, 3, -4, 9),
      'Sine wave': functionPreset('sin(x)', -6.3, 6.3, -1.5, 1.5, { axisLayout: 'middle' }),
      'Damped oscillation': functionPreset('exp(-0.2*x)*sin(2*x)', 0, 14, -1.1, 1.1),
      'Exponential decay': functionPreset('exp(-x)', 0, 5, 0, 1.2),
      'Gaussian curve': functionPreset('exp(-(x^2)/2)/sqrt(2*pi)', -4, 4, 0, 0.45),
      'RC step response': functionPreset('1 - exp(-x)', 0, 5, 0, 1.2, { xLabel: 'Time / time constant', yLabel: 'Normalized voltage' }),
      'RC low-pass magnitude': functionPreset('1/sqrt(1+x^2)', 0, 5, 0, 1.1, { xLabel: 'Frequency / cutoff frequency', yLabel: 'Magnitude' }),
      'Amplitude modulation': functionPreset('(1+0.55*cos(x))*cos(8*x)', 0, 6.3, -1.7, 1.7, { xLabel: 'Time (s)', yLabel: 'Amplitude' }),
      'Gibbs phenomenon': {
        title: '', xLabel: 'x', yLabel: 'y', xMin: -3.8, xMax: 3.8, yMin: -1.4, yMax: 1.4,
        grid: true, xTicks: [],
        series: [
          { ...squareWave, terms: 0, color: 'gray', stroke: 'dashed', label: 'Square wave' },
          { ...squareWave, terms: 8, color: 'blue', stroke: 'solid', label: 'Fourier sum' },
        ],
        action: 'Plot Gibbs example',
      },
    },
    'Data charts': {
      'Scatter plot': {
        xLabel: 'Time (s)', yLabel: 'Distance (m)',
        options: [], xPadding: 0.15, yPadding: 0.15,
        plot: String.raw`\addplot[only marks, mark=*] coordinates {
      (0,0) (1,1.3) (2,2.1) (3,3.6) (4,4.4) (5,6.2)
    };`,
        action: 'Plot scatter preset',
      },
      'Bar chart': {
        xLabel: '', yLabel: 'Count', yMin: 0, yMax: 8,
        options: ['ybar', 'xtick={0,1,2,3}, xticklabels={A,B,C,D}'], xPadding: 0.25, yPadding: 'false',
        plot: String.raw`\addplot[fill=black, fill opacity=0.25] coordinates {
      (0,3) (1,7) (2,5) (3,4)
    };`,
        action: 'Plot bar preset',
      },
      'Line chart': {
        xLabel: 'Time (min)', yLabel: 'Temperature (C)',
        options: [], grid: true, xPadding: 0.08, yPadding: 0.15,
        plot: String.raw`\addplot[thick, mark=*] coordinates {
      (0,21) (1,28) (2,39) (3,47) (4,51) (5,53)
    };`,
        action: 'Plot line preset',
      },
    },
  },
};
