# Chart Learning App Development Task List

> [!NOTE]
> 初期の作業リストです。建玉入力・損益計算・技タグ・履歴・整合性評価は、現在のアプリからは削除しています。今の使い方は `walkthrough.md` を参照してください。

- [x] **Project Initialization**
  - [x] Create `chart_learning_app` directory
  - [x] Create `index.html` structure
  - [x] Create `style.css` base styles
  - [x] Create `script.js` skeleton

- [x] **Core Functionality Implementation**
  - [x] **Image Loading**: Implement drag-and-drop or file input for chart images.
  - [x] **Canvas Rendering**: Draw the image on the canvas.
  - [x] **Overlay Logic**: Create a semi-transparent or opaque overlay covering the right 90% of the image initially.
  - [x] **Sliding Mechanism**: Implement "Next Day" button to slide the overlay by a calculated step (width/20-30).

- [x] **Enhancements**
  - [x] **Core Debugging**: Fix upload update issues.
  - [x] **Step Size Control**: Add buttons and input for pixel-perfect steps.
  - [x] **Zoom Controls**: Add Zoom In/Out buttons.

- [x] **User Interaction & Data Handling**
  - [x] **Vertical Position Input**: Layout adjustment.
  - [x] **Stock Price Input**: Input for PL calculation.
  - [x] **History Tracking**: Store the position data for each step.
  - [x] **Pattern Tagging**: Allow users to tag "Techniques".

- [x] **Profit/Loss Calculation**
  - [x] **Logic**: Weighted average price and PL tracking.
  - [x] **Display**: Real-time PL updates.

- [x] **Evaluation & Result Display**
  - [x] **Overlay Results**: Draw the position history on the chart after completion.
  - [x] **Evaluation Logic**: Compare user inputs with tagged patterns.

- [x] **UI Polish**
  - [x] Apply professional styling (dark mode, clear fonts).
  - [x] Ensure responsive layout for different screen sizes.

- [x] **Verification**
  - [x] Create `walkthrough.md` with usage instructions.
