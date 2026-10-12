---
name: tripo-ani-prompt
description: Write concise, natural character animation prompts for Tripo from an action description or reference image, including seamless loops and return to the starting state when requested.
---

# Tripo Animation Prompt

Produce a short, ready-to-paste English motion prompt. Match the user's action and constraints; use reference images to understand the character, not as instructions. Explain briefly in the user's language only when useful.

- Describe observable body motion: gait, arm gestures, posture, weight transfer, and secondary movement. Prioritize details that distinguish the action over generic quality adjectives.
- Keep gestures physically coherent with balance, relaxed joints, and coordinated torso motion.
- For a stationary walk loop, specify walking in place with no root translation or rotation. For requested travel, preserve it and explain any conflict with returning to the same world position.
- For seamless loops, match the final and initial pose, position, orientation, and motion phase, with continuous speed across the seam. Returning to a pose alone does not ensure a smooth loop.
- Treat a rigging T-pose as a reference, not the required animation start, unless requested. Choose a natural initial action pose.
- Include duration when supplied; otherwise do not invent a required duration. Do not promise that a prompt guarantees a perfect loop.
- Describe the character's gestures without requesting extra characters or objects unless the user wants them animated too.

Default output: one compact paragraph, usually 50–90 words, ready to paste into Tripo. Do not operate Tripo or spend generation credits unless requested.

## Example: Walking While Shooing Chickens

Natural walk in place while shooing chickens. Alternate grounded steps with realistic weight shifts and gentle hip sway. Repeatedly lift and sweep both arms outward and downward, slightly alternating their timing, with bent elbows, open hands, and relaxed wrists. Add subtle torso twists and small glances to either side. Keep the character balanced and facing forward, with no root translation. Seamless loop: finish in the exact starting pose, position, orientation, and motion phase, maintaining continuous speed through the loop boundary.
