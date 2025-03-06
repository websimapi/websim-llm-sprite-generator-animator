import * as websim from 'websim';

// State
let spriteImage = null;
let animationFrames = {
  idle: null,
  walkLeft: [],
  walkRight: []
};
let character = {
  x: 150,
  y: 150,
  width: 64,
  height: 64,
  speed: 5,
  direction: 'right',
  state: 'idle',
  animationFrame: 0
};
let keys = {};
let gameActive = false;
let animationInterval = null;

// DOM Elements
const generateBtn = document.getElementById('generateBtn');
const animateBtn = document.getElementById('animateBtn');
const spritePrompt = document.getElementById('spritePrompt');
const spriteContainer = document.getElementById('spriteContainer');
const spriteImage_el = document.getElementById('spriteImage');
const loadingIndicator = document.getElementById('loadingIndicator');
const animationLoadingIndicator = document.getElementById('animationLoadingIndicator');
const spriteInfo = document.getElementById('spriteInfo');
const spriteDescription = document.getElementById('spriteDescription');
const animationContainer = document.getElementById('animationContainer');
const framesContainer = document.getElementById('framesContainer');
const gameContainer = document.getElementById('gameContainer');
const gameCanvas = document.getElementById('gameCanvas');

// Event Listeners
generateBtn.addEventListener('click', generateSprite);
animateBtn.addEventListener('click', analyzeAndAnimateSprite);
window.addEventListener('keydown', (e) => { keys[e.key] = true; });
window.addEventListener('keyup', (e) => { keys[e.key] = false; });

// Generate a sprite based on user prompt
async function generateSprite() {
  const prompt = spritePrompt.value.trim();
  if (!prompt) {
    alert('Please enter a description for your sprite');
    return;
  }

  // Show loading indicator
  loadingIndicator.classList.remove('hidden');
  spriteContainer.classList.add('hidden');
  spriteInfo.classList.add('hidden');
  animationContainer.classList.add('hidden');
  gameContainer.classList.add('hidden');

  try {
    // Generate pixel art sprite using LLM image generation
    const fullPrompt = `Pixel art sprite of ${prompt}, on a transparent background, simple 8-bit style, front-facing, centered, full body character`;
    const result = await websim.imageGen({
      prompt: fullPrompt,
      aspect_ratio: "1:1"
    });

    console.log("Sprite generated:", result.url);
    
    // Display the generated sprite
    spriteImage = result.url;
    spriteImage_el.src = spriteImage;
    spriteContainer.classList.remove('hidden');
    spriteInfo.classList.remove('hidden');

    // Analyze the sprite with LLM
    const description = await analyzeSpriteWithLLM(spriteImage);
    spriteDescription.textContent = description;

  } catch (error) {
    console.error('Error generating sprite:', error);
    alert('Failed to generate sprite. Please try again.');
  } finally {
    loadingIndicator.classList.add('hidden');
  }
}

// Analyze the sprite using LLM
async function analyzeSpriteWithLLM(imageUrl) {
  try {
    const completion = await websim.chat.completions.create({
      messages: [
        {
          role: "user",
          content: [
            {
              type: "text",
              text: "Describe this pixel art character briefly (color, style, features). How would this character animate if it were to walk left and right?"
            },
            {
              type: "image_url",
              image_url: { url: imageUrl }
            }
          ]
        }
      ]
    });
    
    return completion.content;
  } catch (error) {
    console.error('Error analyzing sprite:', error);
    return "Unable to analyze the sprite.";
  }
}

// Generate animation frames based on LLM analysis
async function analyzeAndAnimateSprite() {
  if (!spriteImage) {
    alert('Please generate a sprite first');
    return;
  }

  animationLoadingIndicator.classList.remove('hidden');
  
  try {
    // Get animation suggestions from LLM
    const completion = await websim.chat.completions.create({
      messages: [
        {
          role: "system",
          content: "You are a pixel art animator expert. Generate JSON data to describe how to animate this character."
        },
        {
          role: "user",
          content: [
            {
              type: "text",
              text: `Look at this pixel art character. I need to animate it for walking left and right. 
              Provide JSON output with the following structure:
              {
                "frameCount": number (2-4 recommended),
                "animations": {
                  "walkRight": [
                    { "xOffset": number, "yOffset": number, "rotation": number, "mirror": boolean }
                  ],
                  "walkLeft": [
                    { "xOffset": number, "yOffset": number, "rotation": number, "mirror": boolean }
                  ]
                }
              }
              The values should represent transformations to apply to the base sprite to create animation frames.
              xOffset/yOffset are pixel shifts, rotation is in degrees, mirror indicates if the image should be flipped.`
            },
            {
              type: "image_url",
              image_url: { url: spriteImage }
            }
          ]
        }
      ],
      json: true
    });

    const animationData = JSON.parse(completion.content);
    generateAnimationFrames(animationData);
    
  } catch (error) {
    console.error('Error generating animation:', error);
    alert('Failed to generate animation. Please try again.');
  } finally {
    animationLoadingIndicator.classList.add('hidden');
  }
}

// Generate the actual animation frames
function generateAnimationFrames(animationData) {
  // Clear previous frames
  framesContainer.innerHTML = '';
  animationFrames.walkLeft = [];
  animationFrames.walkRight = [];
  
  // Set idle frame (original image)
  animationFrames.idle = spriteImage;
  
  console.log("Animation data:", animationData);
  
  // Create a frame using the base image
  const createFrame = (transform) => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const img = new Image();
    
    return new Promise((resolve) => {
      img.onload = () => {
        // Make canvas match image dimensions
        canvas.width = img.width;
        canvas.height = img.height;
        
        // Clear canvas
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        
        // Set transform origin to center
        ctx.translate(canvas.width / 2, canvas.height / 2);
        
        // Apply rotation if specified
        if (transform.rotation) {
          ctx.rotate(transform.rotation * Math.PI / 180);
        }
        
        // Apply mirror if specified
        if (transform.mirror) {
          ctx.scale(-1, 1);
        }
        
        // Draw the image with offsets
        ctx.drawImage(
          img, 
          -img.width / 2 + (transform.xOffset || 0), 
          -img.height / 2 + (transform.yOffset || 0), 
          img.width, 
          img.height
        );
        
        // Reset transformations
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        
        // Get data URL
        const frameUrl = canvas.toDataURL();
        resolve(frameUrl);
      };
      img.crossOrigin = "anonymous";  // Enable cross-origin loading
      img.src = spriteImage;
      
      // Handle loading errors
      img.onerror = () => {
        console.error("Failed to load image for animation frame", spriteImage);
        // Fallback to using the original image
        resolve(spriteImage);
      };
    });
  };

  const renderAllFrames = async () => {
    try {
      // Create a simple animation if LLM didn't provide proper data
      if (!animationData.animations || 
          (!animationData.animations.walkRight || !animationData.animations.walkLeft ||
           !animationData.animations.walkRight.length || !animationData.animations.walkLeft.length)) {
        
        console.log("Creating default animations");
        
        // Default animation data
        animationData = {
          frameCount: 2,
          animations: {
            walkRight: [
              { xOffset: 2, yOffset: 0, rotation: 0, mirror: false },
              { xOffset: -2, yOffset: 0, rotation: 0, mirror: false }
            ],
            walkLeft: [
              { xOffset: 2, yOffset: 0, rotation: 0, mirror: true },
              { xOffset: -2, yOffset: 0, rotation: 0, mirror: true }
            ]
          }
        };
      }
      
      // Walk Right frames
      if (animationData.animations.walkRight) {
        for (const transform of animationData.animations.walkRight) {
          const frameUrl = await createFrame(transform);
          animationFrames.walkRight.push(frameUrl);
          
          // Display frame in UI
          const frameDiv = document.createElement('div');
          frameDiv.className = 'frame';
          const frameImg = document.createElement('img');
          frameImg.src = frameUrl;
          const frameLabel = document.createElement('div');
          frameLabel.className = 'frame-label';
          frameLabel.textContent = 'Walk Right';
          frameDiv.appendChild(frameImg);
          frameDiv.appendChild(frameLabel);
          framesContainer.appendChild(frameDiv);
        }
      }
      
      // Walk Left frames
      if (animationData.animations.walkLeft) {
        for (const transform of animationData.animations.walkLeft) {
          const frameUrl = await createFrame(transform);
          animationFrames.walkLeft.push(frameUrl);
          
          // Display frame in UI
          const frameDiv = document.createElement('div');
          frameDiv.className = 'frame';
          const frameImg = document.createElement('img');
          frameImg.src = frameUrl;
          const frameLabel = document.createElement('div');
          frameLabel.className = 'frame-label';
          frameLabel.textContent = 'Walk Left';
          frameDiv.appendChild(frameImg);
          frameDiv.appendChild(frameLabel);
          framesContainer.appendChild(frameDiv);
        }
      }
      
      // Display the original/idle frame
      const idleDiv = document.createElement('div');
      idleDiv.className = 'frame';
      const idleImg = document.createElement('img');
      idleImg.src = spriteImage;
      const idleLabel = document.createElement('div');
      idleLabel.className = 'frame-label';
      idleLabel.textContent = 'Idle';
      idleDiv.appendChild(idleImg);
      idleDiv.appendChild(idleLabel);
      framesContainer.appendChild(idleDiv);
      
      console.log("Animation frames generated:", {
        idle: animationFrames.idle,
        walkLeft: animationFrames.walkLeft.length,
        walkRight: animationFrames.walkRight.length
      });
      
      // Show animation container and game
      animationContainer.classList.remove('hidden');
      gameContainer.classList.remove('hidden');
      
      // Initialize game
      initGame();
    } catch (error) {
      console.error("Error rendering animation frames:", error);
      alert("There was a problem creating the animation frames. Trying to continue anyway.");
      
      // Try to continue with the game even if animation failed
      animationContainer.classList.remove('hidden');
      gameContainer.classList.remove('hidden');
      initGame();
    }
  };
  
  renderAllFrames();
}

// Initialize the game
function initGame() {
  // Clear previous game state
  if (gameActive) {
    clearInterval(animationInterval);
    gameCanvas.innerHTML = '';
  }
  
  // Reset character position
  character.x = Math.floor(gameCanvas.clientWidth / 2) - (character.width / 2);
  character.y = Math.floor(gameCanvas.clientHeight / 2) - (character.height / 2);
  character.state = 'idle';
  character.direction = 'right';
  character.animationFrame = 0;
  
  // Create character element
  const characterEl = document.createElement('img');
  characterEl.className = 'character';
  characterEl.src = animationFrames.idle;
  characterEl.style.width = `${character.width}px`;
  characterEl.style.height = `${character.height}px`;
  characterEl.style.left = `${character.x}px`;
  characterEl.style.top = `${character.y}px`;
  gameCanvas.appendChild(characterEl);
  
  // Set up game loop
  gameActive = true;
  let frameCount = 0;
  
  console.log("Game initialized, character at:", character.x, character.y);
  console.log("Available animations:", {
    idle: Boolean(animationFrames.idle),
    walkLeft: animationFrames.walkLeft.length,
    walkRight: animationFrames.walkRight.length
  });
  
  animationInterval = setInterval(() => {
    frameCount++;
    
    // Handle movement
    let isMoving = false;
    
    // Left movement
    if (keys['ArrowLeft'] || keys['a']) {
      character.x -= character.speed;
      character.direction = 'left';
      character.state = 'walkLeft';
      isMoving = true;
    }
    // Right movement
    else if (keys['ArrowRight'] || keys['d']) {
      character.x += character.speed;
      character.direction = 'right';
      character.state = 'walkRight';
      isMoving = true;
    }
    // Up movement
    if (keys['ArrowUp'] || keys['w']) {
      character.y -= character.speed;
      isMoving = true;
      // Keep current horizontal state if already moving horizontally
      if (character.state !== 'walkLeft' && character.state !== 'walkRight') {
        character.state = character.direction === 'left' ? 'walkLeft' : 'walkRight';
      }
    }
    // Down movement
    else if (keys['ArrowDown'] || keys['s']) {
      character.y += character.speed;
      isMoving = true;
      // Keep current horizontal state if already moving horizontally
      if (character.state !== 'walkLeft' && character.state !== 'walkRight') {
        character.state = character.direction === 'left' ? 'walkLeft' : 'walkRight';
      }
    }
    
    // Keep character within bounds
    character.x = Math.max(0, Math.min(gameCanvas.clientWidth - character.width, character.x));
    character.y = Math.max(0, Math.min(gameCanvas.clientHeight - character.height, character.y));
    
    // Update character position
    characterEl.style.left = `${character.x}px`;
    characterEl.style.top = `${character.y}px`;
    
    // Handle animation
    if (!isMoving) {
      character.state = 'idle';
      characterEl.src = animationFrames.idle;
    } else {
      // Change animation frame every 10 frames
      if (frameCount % 10 === 0) {
        const frames = animationFrames[character.state];
        if (frames && frames.length > 0) {
          character.animationFrame = (character.animationFrame + 1) % frames.length;
          characterEl.src = frames[character.animationFrame];
        } else if (character.state === 'walkLeft' && animationFrames.walkRight.length > 0) {
          // Fallback: use flipped walkRight frames if walkLeft not available
          characterEl.style.transform = 'scaleX(-1)';
          character.animationFrame = (character.animationFrame + 1) % animationFrames.walkRight.length;
          characterEl.src = animationFrames.walkRight[character.animationFrame];
        } else if (character.state === 'walkRight' && animationFrames.walkLeft.length > 0) {
          // Fallback: use flipped walkLeft frames if walkRight not available
          characterEl.style.transform = 'scaleX(1)';
          character.animationFrame = (character.animationFrame + 1) % animationFrames.walkLeft.length;
          characterEl.src = animationFrames.walkLeft[character.animationFrame];
        } else {
          // Ultimate fallback: use idle frame
          characterEl.src = animationFrames.idle;
        }
      }
    }
  }, 1000 / 60); // 60 FPS
}