export function QuickStart() {
  return (
    <section id="quick-start" aria-label="Quick start">
      <ol>
        <li>
          <strong>Try one bit.</strong> In Circuit Builder, open Half adder. Set A to 1 and B to 0.
          Sum reads 1. Set B to 1 too. Now Carry reads 1 and Sum reads 0. Explore XOR and AND in
          Learn to see why.
        </li>
        <li>
          <strong>Check your wiring.</strong> With the half adder still open, choose Challenges →
          Custom testbench. Enter <code>1 1 -&gt; 0 1</code> and run tests. Expect 1/1. Change the
          last digit to 0 to see which output differs.
        </li>
        <li>
          <strong>Reuse your work.</strong> Save the drawing, then use Save as Component → Publish
          locally. Start a new drawing and find your block in the palette. Connect two inputs and
          two probes to repeat the experiment.
        </li>
        <li>
          <strong>Follow a program.</strong> Open CPU Workspace and run Sum 1 to 5. At Halted, R0,
          R3 and RAM[3] should all read 0F (15). Reset and step through one instruction at a time.
        </li>
      </ol>
      <p>
        Save before opening another drawing. Tab to parts, wires or ports and press Enter to select.
        Escape cancels. A dash means a signal is unresolved. Check for missing inputs.
      </p>
    </section>
  )
}
