# BitLab 8-bit CPU

Four unsigned registers R0–R3 and two flags Z and C reset to zero. The 8-bit program counter addresses 256 instructions in a separate read-only program store. RAM contains 16 independently addressed bytes. Addresses are absolute. There is no stack, interrupt controller or memory-mapped I/O.

## Encoding

Each 16-bit word has opcode [15:12], destination [11:10], source [9:8] and literal [7:0]. Unused bits must be zero. Hex words are written most significant digit first. Assembly accepts decimal, 0x hex, 0b binary, comma-separated operands, case-insensitive labels and semicolon comments. Labels denote word addresses. In hex mode enter exactly four hex digits per word, optionally prefixed by 0x, separated by whitespace.

| Opcode     | Assembly                  | Effect                                       |
| ---------- | ------------------------- | -------------------------------------------- |
| 0          | NOP                       | Advance                                      |
| 1          | LDI Rd, imm               | Load 0–255                                   |
| 2          | MOV Rd, Rs                | Copy register                                |
| 3          | LOAD Rd, addr             | Read RAM 0–15                                |
| 4          | STORE Rd, addr            | Write RAM 0–15                               |
| 5, 6       | ADD or SUB Rd, Rs         | Rd becomes Rd ± Rs modulo 256                |
| 7, 8, 9    | AND, OR or XOR Rd, Rs     | Bitwise update of Rd                         |
| A          | CMP Rd, Rs                | Subtract for flags only                      |
| B, C, D, E | JMP, JZ, JNZ or JC target | Jump always, if zero, if nonzero or if carry |
| F          | HALT                      | Freeze with PC pointing at HALT              |

Arithmetic and CMP set Z on a zero result. C records unsigned carry for addition and no borrow for subtraction. Logic sets Z and clears C. Other instructions preserve both flags.

## Timing

ROM and RAM reads are combinational. A rising fetch edge captures the word at PC in IR. The following rising execute edge commits register, RAM, flag and PC changes simultaneously. PC increments modulo 256 unless a branch is taken. HALT is recognized after fetch and prevents the execute edge from changing state. Unused ROM words contain F000. RESET on a rising edge clears all storage except ROM. Reset in the workspace applies a reset pulse and restarts the cycle count.

## Example

```asm
LDI R0, 0
LDI R1, 5
LDI R2, 1
loop: ADD R0, R1
SUB R1, R2
JNZ loop
STORE R0, 3
LOAD R3, 3
HALT
```

The same image in hex is `1000 1405 1801 5100 6600 D003 4003 3C03 F000`. Click ROM address 06 and select Run. At the breakpoint R0 is 0F and RAM[3] is still 00. Select Step instruction to write 0F to RAM, then Run. At halt R0, R3 and RAM[3] all hold 0F.

## Debugging

Clock cycle advances a single fetch or execute phase. Step instruction finishes the current instruction. Run stops before fetching a breakpoint, at HALT or after 1,000 instructions. Step past a breakpoint or remove it to resume. Reset preserves breakpoints. Loading a new image or processor clears them. Switching modules pauses execution and retains the session until reload. Copy your source before refreshing.

## Custom hardware

Choose Edit reference in Builder to expand the processor into a drawing. This replaces the canvas and supports Undo. Save as a component, keeping CLK and RESET inputs and the PC, IR, EXEC, HALT, R0–R3, Z and C probes with their original widths. The workspace discovers compatible published definitions. ROM256 gets the loaded image only inside the workspace. In the builder it returns HALT. The debugger reads the first RAM16 bank in hierarchy order. A compatible pinout does not guarantee a correct implementation. Test the sample and inspect the nested blocks to confirm behavior.
