// ========== TEST CONFIGURATION ==========
// Set this to a timestamp (in seconds) to start the music/lyrics from that point
// Set to 0 to start from the beginning
const TEST_START_TIME = 0; // Example: 35 to start at 35 seconds
// =========================================
const camera = {
    zoom: 1,
    targetZoom: 1,
    fov: 1,
    targetFov: 1,
    timeScale: 1,
    targetTimeScale: 1
};

function lerp(a, b, t) {
    return a + (b - a) * t;
}

function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
}

function smoothNoise(t) {
    return (
        Math.sin(t) * 0.6 +
        Math.sin(t * 1.7 + 1.3) * 0.3 +
        Math.sin(t * 2.9 + 2.1) * 0.15
    );
}



// Star class for draggable dots
class Star {
    constructor(x, y, radius = 2) {
        this.x = x;
        this.y = y;
        this.radius = radius;
        this.vx = (Math.random() - 0.5) * 0.4;
        this.vy = (Math.random() - 0.5) * 0.4;
        this.isDragging = false;
        this.glow = 1;
        this.glowDirection = 1;

        // For smooth dragging physics
        this.prevX = x;
        this.prevY = y;
        this.dragVelocityX = 0;
        this.dragVelocityY = 0;

        // For respawn animation
        this.opacity = 0;
        this.isRespawning = true;
        this.respawnTime = 0;

        // For black hole consumption
        this.isBeingConsumed = false;
        this.consumeProgress = 0;

        // For orbital mechanics in dimension 2
        this.orbitAngle = Math.random() * Math.PI * 2;
        this.orbitRadius = 0;
        this.orbitSpeed = 0;
        this.isOrbiting = false;
        this.isUserOrbiting = false;
        this.orbitRadiusX = 0;
        this.orbitRadiusY = 0;
        this.jitterOffsetX = 0;
        this.jitterOffsetY = 0;
        this.pulseOffset = 0;
        this.pulseOffsetTarget = 0;
        this.noiseSeed = Math.random() * Math.PI * 2;
        this.slingshotTimer = 0;
        this.slingshotBoost = 1;

        // Track if user has interacted with this star
        this.markedByUser = false;

        // Background stars don't explode
        this.isBackgroundStar = false;

        // Depth layer for parallax (0 = far, 1 = near)
        this.depth = Math.random(); // Random depth between 0 and 1
        this.depthScale = 0.4 + this.depth * 0.6; // Scale from 0.4 to 1.0

        // For distance mode star swapping
        this.swapProgress = 0;
        this.swappingPartner = null;
        this.swapStartX = 0;
        this.swapStartY = 0;
        this.swapTargetX = 0;
        this.swapTargetY = 0;
        this.isSwapping = false;

        // Star type properties (for special stars like blue/red)
        this.starType = null; // 'blue', 'red', or null
        this.starImage = null; // Image to render instead of default glow
    }

    update(canvas) {
        // Background stars skip expensive calculations
        if (this.isBackgroundStar) {
            // Handle respawn fade-in animation
            if (this.isRespawning) {
                this.respawnTime += 0.016;
                this.opacity = Math.min(1, this.respawnTime / 1);
                if (this.opacity >= 1) {
                    this.isRespawning = false;
                }
            }

            // Simple movement and bouncing only
            this.x += this.vx * dimensionMultiplier;
            this.y += this.vy * dimensionMultiplier;

            // Bounce off walls
            if (this.x - this.radius < 0 || this.x + this.radius > canvas.width) {
                this.vx *= -0.9;
                this.x = Math.max(this.radius, Math.min(canvas.width - this.radius, this.x));
            }
            if (this.y - this.radius < 0 || this.y + this.radius > canvas.height) {
                this.vy *= -0.9;
                this.y = Math.max(this.radius, Math.min(canvas.height - this.radius, this.y));
            }

            // Minimal friction
            this.vx *= 0.99;
            this.vy *= 0.99;
            return;
        }

        // Regular stars with full update logic
        // Handle respawn fade-in animation
        if (this.isRespawning) {
            this.respawnTime += 0.016;
            this.opacity = Math.min(1, this.respawnTime / 1);
            if (this.opacity >= 1) {
                this.isRespawning = false;
            }
        }

        // Handle black hole consumption
        if (this.isBeingConsumed) {
            this.consumeProgress += 0.05;
            this.opacity = Math.max(0, 1 - this.consumeProgress);

            // Move towards black hole center
            const dx = blackHole.x - this.x;
            const dy = blackHole.y - this.y;
            this.x += dx * 0.15;
            this.y += dy * 0.15;

            if (this.consumeProgress >= 1) {
                this.respawn(canvas);
                this.isBeingConsumed = false;
                this.consumeProgress = 0;
            }
            return;
        }

        // Handle star swapping in distance mode
        if (this.isSwapping && this.swappingPartner) {
            const swapDuration = 0.6; // 0.6 seconds for the swap animation
            this.swapProgress += 0.016 / swapDuration;

            if (this.swapProgress >= 1) {
                // Swap complete - snap to target position and finish
                this.x = this.swapTargetX;
                this.y = this.swapTargetY;
                this.isSwapping = false;
                this.swappingPartner = null;
                this.swapProgress = 0;
            } else {
                // Smoothly interpolate to target position using easeOutCubic
                const easeProgress = easeOutCubic(this.swapProgress);

                // Use stored starting position (captured when swap started)
                const startX = this.swapStartX !== undefined ? this.swapStartX : this.x;
                const startY = this.swapStartY !== undefined ? this.swapStartY : this.y;

                this.x = startX + (this.swapTargetX - startX) * easeProgress;
                this.y = startY + (this.swapTargetY - startY) * easeProgress;

                // Stop normal physics during swap
                this.vx = 0;
                this.vy = 0;
            }
            return;
        }

        // Apply parallax offset based on depth and mouse position
        if (!this.isDragging && !this.isOrbiting && !this.isUserOrbiting) {
            const dx = mouseX - this.x;
            const dy = mouseY - this.y;
            const dist = Math.hypot(dx, dy);
            const attractRadius = 100;

            if (dist < attractRadius && dist > 1) {
                // Only attract when mouse is moving slowly (reuse calmness from constellation system)
                const calmness = constellationHover.calmness;
                const proximity = 1 - dist / attractRadius;
                const strength = proximity * calmness * 0.04;

                this.vx += (dx / dist) * strength;
                this.vy += (dy / dist) * strength;
            }
        }

        let skipPhysics = false;
        if (this.isUserOrbiting && !this.isDragging) {
            const chaos = chaosProgress;
            const noise = smoothNoise(warpPhase * 0.8 + this.noiseSeed);
            const speedFlux = 1 + chaos * 0.35 * noise;
            const slingshot = this.slingshotBoost;
            const speedMultiplier = (isAltDimension ? 2.4 : 1) * speedFlux * slingshot;
            const wobble = isAltDimension
                ? Math.sin(this.orbitAngle * 3 + this.depth * 4) * (2 + chaos * 6)
                : 0;

            const jitterAmp = chaos * (0.6 + beatIntensity * 2.2);
            const jitterPhase = warpPhase * 6 + this.noiseSeed * 3;
            const jitter = Math.sin(jitterPhase) * jitterAmp;
            const jitterX = -Math.sin(this.orbitAngle) * jitter;
            const jitterY = Math.cos(this.orbitAngle) * jitter;
            this.jitterOffsetX = lerp(this.jitterOffsetX, jitterX, 0.12);
            this.jitterOffsetY = lerp(this.jitterOffsetY, jitterY, 0.12);

            this.pulseOffset = lerp(this.pulseOffset, this.pulseOffsetTarget, 0.08);
            this.pulseOffsetTarget *= 0.92;

            this.orbitAngle += this.orbitSpeed * speedMultiplier;
            const radiusX = this.orbitRadiusX + wobble + this.pulseOffset;
            const radiusY = this.orbitRadiusY - wobble + this.pulseOffset;
            this.x = blackHole.x + Math.cos(this.orbitAngle) * radiusX + this.jitterOffsetX;
            this.y = blackHole.y + Math.sin(this.orbitAngle) * radiusY + this.jitterOffsetY;
            this.vx = 0;
            this.vy = 0;
            skipPhysics = true;
        }

        if (!skipPhysics) {
            // Black hole gravity and orbital effect
            const dx = blackHole.x - this.x;
            const dy = blackHole.y - this.y;
            const distance = Math.sqrt(dx * dx + dy * dy);

            // In dimension 2, stars orbit the black hole
            if (currentDimension === 'dimension2' && !this.isDragging) {
                if (!this.isOrbiting && distance < blackHole.pullRadius) {
                    // Initialize orbit when entering pull radius
                    this.isOrbiting = true;
                    this.orbitRadius = distance;
                    this.orbitAngle = Math.atan2(dy, dx);
                    // Orbital speed varies by distance and depth - closer orbits faster, near stars orbit faster
                    const depthSpeedMultiplier = 0.5 + this.depth * 1.5; // 0.5x to 2x based on depth
                    this.orbitSpeed = (0.008 + (1 - distance / blackHole.pullRadius) * 0.012) * (Math.random() > 0.5 ? 1 : -1) * depthSpeedMultiplier;
                }

                if (this.isOrbiting) {
                    // Slowly pull orbit inward
                    this.orbitRadius = Math.max(blackHole.consumeRadius + 20, this.orbitRadius * 0.995);

                    // Update orbital angle
                    const chaos = chaosProgress;
                    const noise = smoothNoise(warpPhase * 0.9 + this.noiseSeed * 1.3);
                    const speedFlux = 1 + chaos * 0.3 * noise;
                    const slingshot = this.slingshotBoost;
                    const speedMultiplier = (isAltDimension ? 2.2 : 1) * speedFlux * slingshot;
                    this.orbitAngle += this.orbitSpeed * speedMultiplier;

                    // Calculate orbital position
                    const wobble = isAltDimension
                        ? Math.sin(this.orbitAngle * 2.5 + this.depth * 3) * (1.5 + chaos * 5)
                        : 0;

                    const jitterAmp = chaos * (0.5 + beatIntensity * 2);
                    const jitterPhase = warpPhase * 5.5 + this.noiseSeed * 2.5;
                    const jitter = Math.sin(jitterPhase) * jitterAmp;
                    const jitterX = -Math.sin(this.orbitAngle) * jitter;
                    const jitterY = Math.cos(this.orbitAngle) * jitter;
                    this.jitterOffsetX = lerp(this.jitterOffsetX, jitterX, 0.1);
                    this.jitterOffsetY = lerp(this.jitterOffsetY, jitterY, 0.1);

                    this.pulseOffset = lerp(this.pulseOffset, this.pulseOffsetTarget, 0.08);
                    this.pulseOffsetTarget *= 0.92;

                    this.x = blackHole.x + Math.cos(this.orbitAngle) * (this.orbitRadius + wobble + this.pulseOffset) + this.jitterOffsetX;
                    this.y = blackHole.y + Math.sin(this.orbitAngle) * (this.orbitRadius - wobble + this.pulseOffset) + this.jitterOffsetY;

                    // If pulled too close, break orbit and push outward
                    if (this.orbitRadius <= blackHole.consumeRadius + 25) {
                        this.isOrbiting = false;
                        const safeDistance = Math.max(1, this.orbitRadius);
                        const push = (blackHole.consumeRadius + 25 - this.orbitRadius) / (blackHole.consumeRadius + 25);
                        this.vx = (Math.cos(this.orbitAngle) * push * 4) + (Math.random() - 0.5) * 0.5;
                        this.vy = (Math.sin(this.orbitAngle) * push * 4) + (Math.random() - 0.5) * 0.5;
                        this.x = blackHole.x + Math.cos(this.orbitAngle) * safeDistance;
                        this.y = blackHole.y + Math.sin(this.orbitAngle) * safeDistance;
                    }

                    // Reset velocity since position is controlled by orbit
                    this.vx = 0;
                    this.vy = 0;
                }
            } else {
                // Dimension 1: normal gravity pull
                this.isOrbiting = false;

                if (distance < blackHole.pullRadius && !this.isDragging) {
                    // Apply gravitational pull
                    const pullStrength = (1 - distance / blackHole.pullRadius) * 0.5;
                    this.vx += (dx / distance) * pullStrength;
                    this.vy += (dy / distance) * pullStrength;

                    // If too close to the surface, push outward instead of consuming
                    if (distance < blackHole.consumeRadius) {
                        const safeDistance = Math.max(1, distance);
                        const pushStrength = (blackHole.consumeRadius - safeDistance) / blackHole.consumeRadius;
                        this.vx -= (dx / safeDistance) * (pushStrength * 3 + 0.5);
                        this.vy -= (dy / safeDistance) * (pushStrength * 3 + 0.5);
                        this.x -= (dx / safeDistance) * 2;
                        this.y -= (dy / safeDistance) * 2;
                    }
                }
            }
        }

        // Only float if not being dragged
        if (!this.isDragging) {
            this.x += this.vx * dimensionMultiplier;
            this.y += this.vy * dimensionMultiplier;

            // Bounce off walls with damping
            if (this.x - this.radius < 0 || this.x + this.radius > canvas.width) {
                this.vx *= -0.8;
                this.x = Math.max(this.radius, Math.min(canvas.width - this.radius, this.x));
            }
            if (this.y - this.radius < 0 || this.y + this.radius > canvas.height) {
                this.vy *= -0.8;
                this.y = Math.max(this.radius, Math.min(canvas.height - this.radius, this.y));
            }

            // Apply friction
            const friction = currentDimension === 'dimension2' ? 0.995 : 0.992;
            this.vx *= friction;
            this.vy *= friction;
        }

        // Glow pulsing effect
        const glowSpeed = currentDimension === 'dimension2' ? 0.04 : 0.02;
        this.glow += this.glowDirection * glowSpeed;
        if (this.glow > 1.5 || this.glow < 0.8) {
            this.glowDirection *= -1;
        }
    }

    startDrag(x, y) {
        this.isDragging = true;
        this.prevX = x;
        this.prevY = y;
        this.dragVelocityX = 0;
        this.dragVelocityY = 0;
        this.markedByUser = true; // Mark star as user-interacted
        this.isUserOrbiting = false;
    }

    drag(x, y) {
        if (this.isDragging) {
            this.dragVelocityX = x - this.prevX;
            this.dragVelocityY = y - this.prevY;

            this.x = x;
            this.y = y;

            this.prevX = x;
            this.prevY = y;
        }
    }

    release() {
        if (this.isDragging) {
            const slingshotPower = currentDimension === 'dimension2' ? 2.5 : 1.5;
            this.vx = this.dragVelocityX * slingshotPower;
            this.vy = this.dragVelocityY * slingshotPower;
            this.isDragging = false;
            this.isOrbiting = false; // Dragging breaks orbit
        }
    }

    setUserOrbit(blackHole) {
        const dx = this.x - blackHole.x;
        const dy = this.y - blackHole.y;
        const distance = Math.sqrt(dx * dx + dy * dy);
        const minOrbit = blackHole.consumeRadius + 35;
        const maxOrbit = blackHole.glowRadius * 1.05;

        if (distance > maxOrbit) {
            return false;
        }

        const orbitRadius = Math.max(minOrbit, distance);
        const speedScale = Math.min(1.6, Math.max(0.6, minOrbit / orbitRadius));
        this.isUserOrbiting = true;
        this.isOrbiting = false;
        this.orbitRadiusX = orbitRadius;
        this.orbitRadiusY = orbitRadius;
        this.orbitAngle = Math.atan2(dy, dx);
        this.orbitSpeed = 0.007 * speedScale * (Math.random() > 0.5 ? 1 : -1);
        this.vx = 0;
        this.vy = 0;
        return true;
    }

    draw(ctx) {
        const finalOpacity = this.opacity;

        // Apply gravitational lensing distortion
        const distorted = getDistortedPosition(this.x, this.y, blackHole);

        // If this is a special star with an image, render the image
        if (this.starImage && this.starImage.complete && this.starImage.naturalWidth > 0) {
            const imageSize = 80 * this.depthScale; // Size of the star image
            ctx.save();
            ctx.globalAlpha = finalOpacity;
            ctx.drawImage(this.starImage, distorted.x - imageSize / 2, distorted.y - imageSize / 2, imageSize, imageSize);
            ctx.restore();
            return; // Don't draw the normal glow
        }

        // Apply depth scaling
        const scaledRadius = this.radius * this.depthScale;

        // ---- DOLLAR SIGN MODE ----
        if (starDisplayMode === 'dollar') {
            const t = Math.min(1, starDisplayTransition);
            const fontSize = Math.max(10, scaledRadius * 5 * t);
            ctx.save();
            // Golden glow
            ctx.shadowColor = 'rgba(255, 200, 50, 0.9)';
            ctx.shadowBlur = 18 * this.glow * this.depthScale;
            ctx.globalAlpha = finalOpacity * t;
            ctx.font = `bold ${fontSize}px 'Segoe UI', sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillStyle = `rgba(255, 255, 255, ${finalOpacity * t})`;
            ctx.fillText('$', distorted.x, distorted.y);
            // Double glow pass
            ctx.shadowBlur = 30 * this.glow * this.depthScale;
            ctx.shadowColor = 'rgba(255, 180, 0, 0.6)';
            ctx.fillText('$', distorted.x, distorted.y);
            ctx.restore();
            return;
        }

        // ---- NEON PINK MODE ----
        const isNeonPink = starDisplayMode === 'neonPink';
        const neonT = isNeonPink ? Math.min(1, starDisplayTransition) : 0;

        let color1, color2;
        if (neonT > 0) {
            // Blend toward pink based on transition progress
            color1 = `rgba(${Math.round(100 + 155 * neonT)}, ${Math.round(200 * (1 - neonT * 0.6))}, ${Math.round(255 * (1 - neonT * 0.3))}`;
            color2 = `rgba(${Math.round(200 + 55 * neonT)}, ${Math.round(220 * (1 - neonT * 0.5))}, ${Math.round(255 * (1 - neonT * 0.2))}`;
        } else {
            color1 = isAltDimension
                ? 'rgba(255, 120, 100'
                : (currentDimension === 'dimension2'
                    ? 'rgba(120, 180, 240'
                    : 'rgba(100, 200, 255');
            color2 = isAltDimension
                ? 'rgba(255, 190, 160'
                : (currentDimension === 'dimension2'
                    ? 'rgba(190, 220, 255'
                    : 'rgba(200, 220, 255');
        }

        // Soft glow around the star
        const glowRadius = scaledRadius * 3;
        const gradient = ctx.createRadialGradient(distorted.x, distorted.y, 0, distorted.x, distorted.y, glowRadius);
        gradient.addColorStop(0, `${color2}, ${0.8 * this.glow * finalOpacity * this.depthScale})`);
        gradient.addColorStop(0.5, `${color1}, ${0.3 * this.glow * finalOpacity * this.depthScale})`);
        gradient.addColorStop(1, `${color1}, 0)`);

        ctx.save();
        // Extra pink outer glow during neon mode
        if (neonT > 0) {
            ctx.shadowColor = `rgba(255, 50, 150, ${0.7 * neonT})`;
            ctx.shadowBlur = 16 * neonT * this.depthScale;
        }

        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(distorted.x, distorted.y, glowRadius, 0, Math.PI * 2);
        ctx.fill();

        // Bright core dot
        ctx.fillStyle = `${color2}, ${this.glow * finalOpacity * this.depthScale})`;
        ctx.beginPath();
        ctx.arc(distorted.x, distorted.y, scaledRadius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    contains(x, y) {
        if (this.isRespawning && this.opacity < 0.5) {
            return false;
        }

        if (this.isBeingConsumed) {
            return false;
        }

        const dx = x - this.x;
        const dy = y - this.y;
        // Hit detection based on the visible glow (3x radius)
        const hitRadius = this.radius * 2;
        return dx * dx + dy * dy < hitRadius * hitRadius;
    }

    getDistance(other) {
        const dx = this.x - other.x;
        const dy = this.y - other.y;
        return Math.sqrt(dx * dx + dy * dy);
    }

    respawn(canvas) {
        this.x = Math.random() * (canvas.width - 100) + 50;
        this.y = Math.random() * (canvas.height - 100) + 50;

        const baseSpeed = currentDimension === 'dimension2' ? 1.2 : 0.6;
        this.vx = (Math.random() - 0.5) * baseSpeed;
        this.vy = (Math.random() - 0.5) * baseSpeed;

        this.opacity = 0;
        this.isRespawning = true;
        this.respawnTime = 0;
        this.isDragging = false;
        this.markedByUser = false; // Reset user interaction flag
    }
}

// Distortion calculation function
function getDistortedPosition(x, y, blackHole) {
    const dx = x - blackHole.x;
    const dy = y - blackHole.y;
    const distance = Math.sqrt(dx * dx + dy * dy);

    if (distance > blackHole.distortionRadius) {
        return { x, y };
    }

    // Base distortion - pull inward
    const distortionFactor = 1 - (distance / blackHole.distortionRadius);
    const baseDistortion = distortionFactor * distortionFactor * blackHole.distortionStrength;

    // Ripple effect - push outward
    let rippleEffect = 0;
    if (blackHole.isRippling) {
        const rippleDist = Math.abs(distance - blackHole.rippleRadius);
        const rippleWidth = 50;
        if (rippleDist < rippleWidth) {
            rippleEffect = (1 - rippleDist / rippleWidth) * blackHole.rippleStrength;
        }
    }

    // Combine base distortion (inward) and ripple (outward)
    let totalDistortion = baseDistortion - rippleEffect;
    if (isAltDimension) {
        const warp = Math.sin(warpPhase + distance * 0.02) * 0.6;
        totalDistortion += warp * 0.1;
    }
    const angle = Math.atan2(dy, dx);

    return {
        x: x - Math.cos(angle) * totalDistortion * 20,
        y: y - Math.sin(angle) * totalDistortion * 20
    };
}

// Magnetic Field Line class for accretion flow visualization
class MagneticFieldLine {
    constructor(index, total) {
        this.index = index;
        this.baseAngle = (Math.PI * 2 * index) / total;
        this.angle = this.baseAngle;
        this.baseRadius = 70 + index * 30;
        this.opacity = 0.25 + Math.random() * 0.2;
        this.rotationSpeed = 0.0015 + Math.random() * 0.0008;
        this.pulsePhase = Math.random() * Math.PI * 2;
        this.eccentricity = 0.15 + Math.random() * 0.2;
    }

    update(dimension) {
        const speedMultiplier = dimension === 'dimension2' ? 2.2 : 1;
        this.angle += this.rotationSpeed * speedMultiplier;
        this.pulsePhase += 0.02;
    }

    draw(ctx, blackHole, dimension) {
        const isChaos = dimension === 'dimension2';
        const brightness = isChaos ? 1.3 : 1;
        const pulse = Math.sin(this.pulsePhase) * 3;
        const radiusX = this.baseRadius + pulse;
        const radiusY = (this.baseRadius * (1 - this.eccentricity)) + pulse * 0.6;
        const color =
            isAltDimension ? '255, 120, 100' : (isChaos ? '120, 180, 240' : '100, 180, 220')

        ctx.save();
        ctx.translate(blackHole.x, blackHole.y);
        ctx.rotate(this.angle);
        ctx.beginPath();
        ctx.ellipse(0, 0, radiusX, radiusY, 0, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(${color}, ${this.opacity * brightness})`;
        ctx.lineWidth = isChaos ? 1.6 : 1.2;
        ctx.shadowBlur = isChaos ? 12 : 6;
        ctx.shadowColor = `rgba(${color}, ${0.5 * brightness})`;
        ctx.stroke();
        ctx.restore();
    }
}

// Timeline class for song progress visualization
class Timeline {
    constructor(y) {
        this.y = y;
        this.totalDuration = 205; // Song duration in seconds
        this.width = 400; // Timeline width in pixels
        this.height = 3; // Line thickness
        this.glowSize = 50; // Width of the moving glow segment

        // Chaos mode properties
        this.noisePhase = 0;
        this.noiseAmplitude = 0;
    }

    update(currentTime, audioData) {
        // Update noise phase for chaos mode wiggle
        this.noisePhase += 0.05;

        // Increase noise amplitude based on audio in dimension2
        if (currentDimension === 'dimension2' && audioData && audioData.length > 0) {
            let midFreqSum = 0;
            const midRange = Math.floor(bufferLength * 0.4); // Mid range frequencies
            const startIdx = Math.floor(bufferLength * 0.1);
            for (let i = startIdx; i < startIdx + midRange; i++) {
                midFreqSum += audioData[i];
            }
            const midAverage = midFreqSum / midRange;
            this.noiseAmplitude = (midAverage / 255) * 8; // Scale to pixels
        } else {
            this.noiseAmplitude = 0;
        }
    }

    draw(ctx, canvasWidth, canvasHeight, currentTime, audioData) {
        if (currentTime < 0) return;

        const centerX = canvasWidth / 2;
        const startX = centerX - this.width / 2;
        const endX = centerX + this.width / 2;
        const progress = Math.min(1, currentTime / this.totalDuration);

        ctx.save();

        // Draw timeline background line
        const bgColor = isAltDimension
            ? 'rgba(255, 120, 100, 0.18)'
            : (currentDimension === 'dimension2'
                ? 'rgba(255, 100, 234, 0.15)'
                : 'rgba(200, 200, 200, 0.2)');
        ctx.strokeStyle = bgColor;
        ctx.lineWidth = this.height;
        ctx.lineCap = 'round';

        if (currentDimension === 'dimension2') {
            // Chaotic distorted line in dimension2
            ctx.beginPath();
            ctx.moveTo(startX, this.y);

            const segments = 100;
            for (let i = 1; i <= segments; i++) {
                const x = startX + (endX - startX) * (i / segments);
                const noise = Math.sin(this.noisePhase + i * 0.2) * this.noiseAmplitude * 0.5 +
                    Math.sin(this.noisePhase * 0.3 + i * 0.1) * this.noiseAmplitude * 0.3;
                const jitter = (Math.random() - 0.5) * this.noiseAmplitude * 0.2;
                ctx.lineTo(x, this.y + noise + jitter);
            }
            ctx.stroke();
        } else {
            // Plain line in dimension1
            ctx.beginPath();
            ctx.moveTo(startX, this.y);
            ctx.lineTo(endX, this.y);
            ctx.stroke();
        }

        // Draw progress glow
        const glowX = startX + (endX - startX) * progress;
        const glowColor =
            isAltDimension ? 'rgba(255, 130, 110' : (currentDimension === 'dimension2' ? 'rgba(120, 180, 240' : 'rgba(150, 200, 255')

        // Soft glow behind
        const gradient = ctx.createLinearGradient(glowX - this.glowSize / 2, this.y, glowX + this.glowSize / 2, this.y);
        gradient.addColorStop(0, `${glowColor}, 0)`);
        gradient.addColorStop(0.3, `${glowColor}, ${currentDimension === 'dimension2' ? 0.6 : 0.4})`);
        gradient.addColorStop(0.5, `${glowColor}, ${currentDimension === 'dimension2' ? 0.8 : 0.5})`);
        gradient.addColorStop(0.7, `${glowColor}, ${currentDimension === 'dimension2' ? 0.6 : 0.4})`);
        gradient.addColorStop(1, `${glowColor}, 0)`);

        ctx.shadowBlur = currentDimension === 'dimension2' ? 20 : 12;
        ctx.shadowColor = `${glowColor}, 0.6)`;
        ctx.fillStyle = gradient;
        ctx.fillRect(glowX - this.glowSize / 2, this.y - 4, this.glowSize, 8);

        ctx.restore();
    }
}


// Black Hole class
class BlackHole {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        this.radius = 35;
        this.baseRadius = 35;
        this.pullRadius = 170;
        this.glowRadius = 220;
        this.consumeRadius = 55;
        this.rotation = 0;
        this.speed = 1;
        this.isExpanding = false;
        this.expansionProgress = 0;
        this.targetX = 0;
        this.targetY = 0;
        this.audioScale = 1;
        this.pulseScale = 0;
        this.pulseScaleTarget = 0;

        // Spacetime distortion properties
        this.distortionStrength = 0.06; // Softer distortion for red giant
        this.distortionRadius = 220; // Smaller range of distortion effect
        this.baseDistortionStrength = 0.06;
        this.baseDistortionRadius = 220;
        this.altDistortionStrength = 0.14;
        this.altDistortionRadius = 320;
        this.rippleStrength = 0;
        this.rippleRadius = 0;
        this.rippleSpeed = 0;
        this.isRippling = false;

        // Magnetic field lines
        this.fieldLines = [];
        const numLines = 4;
        for (let i = 0; i < numLines; i++) {
            this.fieldLines.push(new MagneticFieldLine(i, numLines));
        }

        // Fade out properties
        this.opacity = 1;
        this.isFadingOut = false;
        this.fadeStartTime = 201.3; // Start fading at song end
        this.fadeDuration = 2; // 2 second fade
    }

    update(canvas, audioData) {
        // Keep black hole centered
        this.x = canvas.width / 2;
        this.y = canvas.height / 2;

        // Expand pull radius in dimension 2 so all stars can orbit
        const targetPullRadius = currentDimension === 'dimension2'
            ? Math.max(canvas.width, canvas.height) * 0.75
            : 220;
        this.pullRadius += (targetPullRadius - this.pullRadius) * 0.08;

        // Keep glow radius separate so visual aura doesn't balloon with pull radius
        const targetGlowRadius = currentDimension === 'dimension2' ? 260 : 220;
        this.glowRadius += (targetGlowRadius - this.glowRadius) * 0.08;

        // Handle expansion animation
        if (this.isExpanding) {
            this.expansionProgress += 0.1;

            if (this.expansionProgress >= 1) {
                this.radius = this.baseRadius;
                this.isExpanding = false;
                this.expansionProgress = 0;
            } else {
                // Expand the black hole
                this.radius = this.baseRadius + (this.baseRadius * 3) * this.expansionProgress;
            }
            return;
        }

        // Handle ripple animation
        if (this.isRippling) {
            this.rippleRadius += this.rippleSpeed;
            this.rippleSpeed += 2; // Accelerate outward
            this.rippleStrength *= 0.92; // Fade out

            if (this.rippleStrength < 0.01 || this.rippleRadius > this.distortionRadius * 2) {
                this.isRippling = false;
                this.rippleStrength = 0;
                this.rippleRadius = 0;
                this.rippleSpeed = 0;
            }
        }

        const targetDistortionStrength = isAltDimension
            ? this.altDistortionStrength
            : this.baseDistortionStrength;
        const targetDistortionRadius = isAltDimension
            ? this.altDistortionRadius
            : this.baseDistortionRadius;
        this.distortionStrength += (targetDistortionStrength - this.distortionStrength) * 0.08;
        this.distortionRadius += (targetDistortionRadius - this.distortionRadius) * 0.08;

        // Audio reactivity - get bass frequencies (lower range)
        if (audioData && audioData.length > 0) {
            let bassSum = 0;
            const bassRange = Math.floor(bufferLength * 0.15); // First 15% for bass
            for (let i = 0; i < bassRange; i++) {
                bassSum += audioData[i];
            }
            const bassAverage = bassSum / bassRange;

            // Scale based on dimension (dimension 2 is more reactive)
            const reactivity = currentDimension === 'dimension2' ? 0.8 : 0.5;
            this.audioScale = 1 + (bassAverage / 255) * reactivity;
            this.radius = this.baseRadius * this.audioScale;
        }

        this.rotation += 0.02;

        // Update field lines
        this.fieldLines.forEach(line => line.update(currentDimension));
    }

    updateOpacity(currentAudioTime) {
        if (currentAudioTime >= this.fadeStartTime) {
            if (!this.isFadingOut) {
                this.isFadingOut = true;
            }
            const timeSinceFadeStart = currentAudioTime - this.fadeStartTime;
            this.opacity = Math.max(0, 1 - (timeSinceFadeStart / this.fadeDuration));
        }
    }

    triggerRipple() {
        this.isRippling = true;
        this.rippleStrength = 0.8;
        this.rippleRadius = this.radius * 2;
        this.rippleSpeed = 3;
    }

    triggerPulse(intensity = 1.5) {
        this.pulseScaleTarget = Math.min(0.6, this.pulseScaleTarget + intensity);
    }



    draw(ctx) {
        // Don't draw if fully faded out
        if (this.opacity <= 0) return;

        ctx.save();
        ctx.globalAlpha = this.opacity;

        // Draw magnetic field lines first (behind black hole)
        this.fieldLines.forEach(line => line.draw(ctx, this, currentDimension));

        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.rotation);

        // Color based on dimension - warm red giant palette
        const glowColor = isAltDimension
            ? 'rgba(255, 130, 110'
            : (currentDimension === 'dimension2'
                ? 'rgba(120, 180, 240'
                : 'rgba(170, 210, 255');
        const glowIntensity = this.audioScale - 1; // 0 to ~0.5-0.8

        // Pulse easing
        this.pulseScale = lerp(this.pulseScale, this.pulseScaleTarget, 0.15);
        this.pulseScaleTarget *= 0.86;

        const pulseScale = 1 + this.pulseScale;
        const coreRadius = this.radius * pulseScale;
        const outerRadius = this.glowRadius * (1 + this.pulseScale * 0.5);

        // Outer pull radius visualization with audio reactivity
        const outerGradient = ctx.createRadialGradient(0, 0, coreRadius, 0, 0, outerRadius);
        outerGradient.addColorStop(0, `${glowColor}, ${0.15 + glowIntensity * 0.3})`);
        outerGradient.addColorStop(1, `${glowColor}, 0)`);
        ctx.fillStyle = outerGradient;
        ctx.beginPath();
        ctx.arc(0, 0, outerRadius, 0, Math.PI * 2);
        ctx.fill();

        // Red giant aura - reactive to bass
        const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, coreRadius);
        gradient.addColorStop(0, isAltDimension ? 'rgba(255, 210, 190, 0.9)' : 'rgba(210, 235, 255, 0.9)');
        gradient.addColorStop(0.5, `${glowColor}, ${0.3 + glowIntensity * 0.4})`);
        gradient.addColorStop(1, `${glowColor}, 0)`);

        ctx.fillStyle = gradient;
        ctx.beginPath();
        ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
        ctx.fill();



        // Draw star image (fallback to a bright core if not loaded yet)
        // Hide center star image during distance mode part 1 to avoid duplicates
        if (!distanceMode.active || distanceMode.part !== 1) {
            const starImage = isAltDimension ? redStarImage : blueStarImage;
            if (starImage.complete && starImage.naturalWidth > 0) {
                const size = coreRadius * 2.4;
                ctx.drawImage(starImage, -size / 2, -size / 2, size, size);
            } else {
                ctx.fillStyle = isAltDimension
                    ? 'rgba(255, 210, 190, 0.95)'
                    : 'rgba(200, 225, 255, 0.95)';
                ctx.beginPath();
                ctx.arc(0, 0, coreRadius * 0.7, 0, Math.PI * 2);
                ctx.fill();
            }
        }

        ctx.restore();
        ctx.restore(); // Restore the opacity
    }
}

// Canvas and context setup
const canvas = document.getElementById('starCanvas');
const ctx = canvas.getContext('2d');

let mouseX = 0;
let mouseY = 0;
let targetMouseX = 0;
let targetMouseY = 0;
let hasPointerMoved = false;

// Load background image
const backgroundImage = new Image();
backgroundImage.src = 'carina.png';

// Load star images
const blueStarImage = new Image();
blueStarImage.src = 'bluestar.png';
const redStarImage = new Image();
redStarImage.src = 'redstar.png';

// Load ending image
const endingImage = new Image();
endingImage.src = 'beyondthestars.png';

// Load puzzle image for lyric effect
const puzzleImage = new Image();
puzzleImage.src = 'puzzle.png';

const lockImage = new Image();
lockImage.src = 'lock.png';

function resizeCanvas() {
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();

    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (!hasPointerMoved) {
        mouseX = canvas.width / 2;
        mouseY = canvas.height / 2;
        targetMouseX = mouseX;
        targetMouseY = mouseY;
    }
}
resizeCanvas();
window.addEventListener('resize', resizeCanvas);

// Audio elements
const explosionSound = document.getElementById('explosionSound');
const backgroundMusic = document.getElementById('backgroundMusic');

// Audio analyzer setup
const audioContext = new (window.AudioContext || window.webkitAudioContext)();
const analyser = audioContext.createAnalyser();
analyser.fftSize = 256;
const bufferLength = analyser.frequencyBinCount;
const dataArray = new Uint8Array(bufferLength);

// Connect audio source to analyzer
const source1 = audioContext.createMediaElementSource(backgroundMusic);
const gainNode = audioContext.createGain();

source1.connect(gainNode);
gainNode.connect(analyser);
analyser.connect(audioContext.destination);

// Initialize music
backgroundMusic.loop = false;

backgroundMusic.volume = 1;

// Lyric timeline (replace with your synced words and seconds)
const lyrics = [
    { time: 15, text: 'tell me do you feel the' },
    { time: 17, text: 'sta' },
    { time: 17.1, text: 'a' },
    { time: 17.3, text: 'a' },
    { time: 17.4, text: 'a' },
    { time: 17.5, text: 'a' },
    { time: 17.5, text: 'a' },
    { time: 17.7, text: 'a' },
    { time: 17.8, text: 'a' },
    { time: 17.9, text: 'a' },
    { time: 18.1, text: 'a' },
    { time: 18.2, text: 'a' },
    { time: 18.3, text: 'a' },
    { time: 18.4, text: 'a' },
    { time: 18.5, text: 'a' },
    { time: 19.1, text: 'a' },
    { time: 20.0, text: 'rs' },
    { time: 21.4, text: 'staaars' },
    { time: 51.5, text: "distance", part: "1" },
    { time: 52.6, text: "distance", part: "1" },
    { time: 53.5, text: "relative", part: "1" },
    { time: 55, text: "distance", part: "1" },
    { time: 55.9, text: "time" },
    { time: 56.4, text: "stands" },
    { time: 57, text: "still again" },
    { time: 58, text: "might be" },
    { time: 59, text: "a little lost" },
    { time: 60, text: "might be seeing" },
    { time: 61.2, text: "nightshot" },
    { time: 62.1, text: "blood drips" },
    { time: 63.2, text: "from the lip" },
    { time: 64.2, text: "same shade" },
    { time: 65.4, text: "as the shift" },
    { time: 66.4, text: "mirror me" },
    { time: 67.3, text: "i hate it all" },
    { time: 72.8, text: "distance", part: "2" },
    { time: 74.0, text: "distance", part: "2" },
    { time: 74.9, text: "relative", part: "2" },
    { time: 76.1, text: "distance", part: "2" },
    { time: 77.1, text: "time" },
    { time: 77.7, text: "stands" },
    { time: 78.1, text: "still again" },
    { time: 79.3, text: "might be" },
    { time: 80.1, text: "a millionaire" },
    { time: 81.8, text: "might be" },
    { time: 82.0, text: "seeing" },
    { time: 82.5, text: "neon" },
    { time: 83.6, text: "blood drips" },
    { time: 84.7, text: "down your nose" },
    { time: 86.1, text: "blue strips" },
    { time: 86.7, text: "down your clothes" },
    { time: 87.9, text: "mirror me" },
    { time: 88.8, text: "i see it all" },
    { time: 90.0, text: "red shifts" },
    { time: 90.5, text: "its" },
    { time: 91.2, text: "astronomical" },
    { time: 102.8, text: "soft" },
    { time: 103.5, text: "red" },
    { time: 104.0, text: "glows" },
    { time: 104.9 , text:"drip down" },
    { time: 105.6, text: "my skin" },
    { time: 107.1, text: "throw my" },
    { time: 107.5, text: "head back" },
    { time: 108.6, text: "and" },
    { time: 109.2, text: "i feel" },
    { time: 110.2, text: "it" },
    { time: 111.3, text: "purple" },
    { time: 112.1, text: "and blue" },
    { time: 112.9, text: "are a" },
    { time: 113.4, text: "shitty kept" },
    { time: 114.3, text: "secret" },
    { time: 115.6, text: "my lungs" },
    { time: 116.5, text: "collapse" },
    { time: 117.6, text: "but" },
    { time: 117.8, text: "i let it in" },
    { time: 137.1, text: "distance", part: "2" },
    { time: 138.2, text: "distance", part: "2" },
    { time: 139.6, text: "relative", part: "2" },
    { time: 140.5, text: "distance", part: "2" },
    { time: 141.4, text: "time" },
    { time: 142.0, text: "stands" },
    { time: 142.5, text: "still again" },
    { time: 143.8, text: "might be" },
    { time: 144.5, text: "a little" },
    { time: 145.6, text: "lost" },
    { time: 145.7, text: "might be" },
    { time: 146.3, text: "seeing" },
    { time: 146.7, text: "nightshot" },
    { time: 146.9, text: "blood drips" },
    { time: 148.9, text: "from my" },
    { time: 149.5, text: "back" },
    { time: 150.0, text: "same shade" },
    { time: 151.0, text: "as the shift" },
    { time: 152.4, text: "mirror me" },
    { time: 153.0, text: "i hate it all" },



];

// 2:21 timestamp aka  

let lyricIndex = 0;
let activeLyrics = [];

// Play button functionality
const playButton = document.getElementById('playButton');
let musicStarted = false;

playButton.addEventListener('click', () => {
    if (!musicStarted) {
        audioContext.resume().then(() => {
            // Set start time for testing
            backgroundMusic.currentTime = TEST_START_TIME;

            // Reset lyric index to match the test start time
            lyricIndex = 0;
            while (lyricIndex < lyrics.length && lyrics[lyricIndex].time < TEST_START_TIME) {
                lyricIndex++;
            }

            backgroundMusic.play().catch(() => console.log('Could not play music'));
        });

        musicStarted = true;
        playButton.classList.add('hidden');

        // Hide tutorial text
        const tutorial = document.getElementById('tutorial');
        if (tutorial) {
            tutorial.classList.add('hidden');
        }
    }
});

function getCurrentAudioTime() {
    return backgroundMusic.currentTime;
}

function spawnLyric(entry) {
    const angle = Math.random() * Math.PI * 2;
    const baseRadius = 60 + Math.random() * 40;
    const baseX = canvas.width / 2 + Math.cos(angle) * baseRadius;
    const baseY = canvas.height / 2 + Math.sin(angle) * baseRadius;
    const drift = 25 + Math.random() * 35;
    const lowerEntry = entry.text.toLowerCase();
const color = lowerEntry === 'purple' ? '180, 80, 255'
    : lowerEntry === 'and blue' ? '80, 160, 255'
    : isAltDimension ? '255, 170, 150'
    : (currentDimension === 'dimension2' ? '170, 210, 255' : '200, 230, 255');

    // Check if this is "beyond the stars" and make it bigger
    const isBeyondTheStars = entry.text.toLowerCase() === 'beyond the stars';
    const isDissolves = entry.text.toLowerCase() === 'dissolves';

    if (isDissolves) {
        // Split "dissolves" into individual letters that disperse
        const letters = entry.text.split('');
        const centerX = baseX;
        const centerY = baseY;

        letters.forEach((letter, index) => {
            // Each letter gets a random dispersal direction
            const letterAngle = Math.random() * Math.PI * 2;
            const letterSpeed = 80 + Math.random() * 120; // Faster dispersal

            activeLyrics.push({
                text: letter,
                age: 0,
                life: 1.8, // Shorter life for dissolving effect
                x: centerX,
                y: centerY,
                vx: Math.cos(letterAngle) * letterSpeed,
                vy: Math.sin(letterAngle) * letterSpeed,
                scale: 1 + Math.random() * 0.2,
                color,
                isDisolvingLetter: true // Flag for special rendering
            });
        });
    } else {
    const isAstronomical = entry.text.toLowerCase() === 'astronomical';
    const specialScale = isBeyondTheStars ? 2.5 : 1 + Math.random() * 0.2;

    activeLyrics.push({
        text: entry.text,
        age: 0,
        life: isAstronomical ? 6.0 : 2.6,
        x: isAstronomical ? canvas.width / 2 : baseX,
        y: isAstronomical ? canvas.height / 2 : baseY,
        vx: isAstronomical ? 0 : Math.cos(angle) * drift,
        vy: isAstronomical ? 0 : Math.sin(angle) * drift * 0.4 - 10,
        scale: specialScale,
        color,
        isAstronomical
    });
}

    // Spawn 500 background stars when "beyond the stars" appears - spit from black hole in spiral
    if (isBeyondTheStars) {
        for (let i = 0; i < 500; i++) {
            // Start all stars at the black hole center
            const bgStar = new Star(blackHole.x, blackHole.y);
            bgStar.isBackgroundStar = true;
            bgStar.opacity = 0;
            bgStar.isRespawning = true;
            bgStar.respawnTime = 0;

            // Spiral pattern with varying speeds
            const spiralAngle = (i / 500) * Math.PI * 8 + i * 0.3; // Multiple spiral arms
            const spiralSpeed = 3 + (i / 500) * 2; // Increase speed along spiral

            // Set velocity in spiral direction
            bgStar.vx = Math.cos(spiralAngle) * spiralSpeed;
            bgStar.vy = Math.sin(spiralAngle) * spiralSpeed;

            backgroundStars.push(bgStar);
        }
    }
}

function updateLyrics(currentTime, dt) {
    while (lyricIndex < lyrics.length && currentTime >= lyrics[lyricIndex].time) {
        const lyric = lyrics[lyricIndex];
        spawnLyric(lyric);

        const lowerText = lyric.text.toLowerCase();
        // When the lyric is exactly "god", burst question marks from the black hole
      
       if (lowerText === 'astronomical') {
    triggerAstronomical();
}

if (lowerText.includes('drips')) {
    triggerDrips();
}

if (lowerText === 'secret') {
    triggerLockBurst();
}

if (lowerText === 'red shifts') {
    isAltDimension = true;
    altDimensionActivatedAt = currentTime;
    chaosProgress = 0;
    warpPhase = 0;
}


// At 2:08 (128s) — fling stars outward from black hole in waves
    

        if (lowerText === 'distance' || lowerText === 'relative') {
            const part = lyric.part ? parseInt(lyric.part) : 1;

            if (!inDistanceMode || distanceMode.part !== part) {
                inDistanceMode = true;
                distanceMode.active = true;
                distanceMode.part = part;
                distanceMode.fadingOut = false;
                distanceMode.fadeOutProgress = 0;

                if (part === 1) {
                    distanceMode.blueInFront = false;
                    distanceMode.swapProgress = 0;
                    distanceMode.endTime = 56;
                    console.log('Distance mode part 1 - stars + ripples');
                } else {
                    distanceMode.endTime = 77.5;
                    console.log('Distance mode part 2 - deep ripples only');
                }
            }

            const isPart2 = part === 2;
            const intensity = isPart2
                ? 5.8 + beatIntensity * 1.2   // jumpscare — much larger burst
                : 0.35 + beatIntensity * 0.4; // part 1 — subtle as before

            lyricPulseQueue.push({
                time: currentTime,
                intensity,
                isDistancePulse: true
            });
            // Part 2 gets a rapid double-hit for extra punch
            lyricPulseQueue.push({
                time: currentTime + (isPart2 ? 0.15 : 0.4),
                intensity: isPart2 ? intensity * 0.6 : intensity,
                isDistancePulse: true
            });
        }


        // At "nightshot", activate nightshot overlay
        if (lowerText === 'nightshot' && !nightshotMode.active) {
            activateNightshot();
        }

        if (lowerText === 'mirror me') {
            activateMirrorMode();
        }

        // At "a millionaire", turn all stars into dollar signs with golden glow
        if (lowerText === 'a millionaire') {
            starDisplayPrevMode = starDisplayMode;
            starDisplayMode = 'dollar';
            starDisplayTransition = 0;
            starDisplayTransitionTarget = 1;
            console.log('Star display mode: dollar signs');
        }

        // At "neon", revert stars to normal with pink glow
        if (lowerText === 'neon' && starDisplayMode === 'dollar') {
            starDisplayPrevMode = starDisplayMode;
            starDisplayMode = 'neonPink';
            starDisplayTransition = 0;
            starDisplayTransitionTarget = 1;
            console.log('Star display mode: neon pink');
        }


        lyricIndex++;
    }

    // Switch to dimension2 at 2:00
    if (currentTime >= 120 && !window.dimension2ActivatedAt143 && !dimensionLocked) {
        window.dimension2ActivatedAt143 = true;
        currentDimension = 'dimension2';
        dimensionMultiplier = 1.8;
        document.body.style.boxShadow = 'inset 0 0 100px rgba(150, 100, 255, 0.3)';
        blackHole.speed = 3;

        // Spawn additional stars for chaotic dimension (from 25 to 50)
        const currentStarCount = stars.length;
        const targetStarCount = 50;
        for (let i = currentStarCount; i < targetStarCount; i++) {
            const x = Math.random() * (canvas.width - 100) + 50;
            const y = Math.random() * (canvas.height - 100) + 50;
            stars.push(new Star(x, y));
        }
        console.log('Switched to dimension2 at 143 seconds');
    }

    // Switch back to dimension1 at 154 seconds (2:34)
    if (currentTime >= 154 && !window.dimension1ActivatedAt154 && !dimensionLocked) {
        window.dimension1ActivatedAt154 = true;
        currentDimension = 'dimension1';
        dimensionMultiplier = 1;
        document.body.style.boxShadow = 'none';
        blackHole.speed = 1;

        // Remove extra stars when returning to normal dimension
        stars = stars.slice(0, 25);
        console.log('Switched back to dimension1 at 154 seconds');
    }

    // At 2:08 (128s) — fling stars outward from black hole in waves
    if (currentTime >= 128 && !window.flingActivatedAt128) {
        window.flingActivatedAt128 = true;

        const nearStars = stars.filter(s =>
            Math.hypot(s.x - blackHole.x, s.y - blackHole.y) < blackHole.pullRadius * 0.8
            && !s.isDragging
        );

        nearStars.sort(() => Math.random() - 0.5);

        const waveSize = 2;
        nearStars.forEach((star, i) => {
            const delay = Math.floor(i / waveSize) * 220;
            setTimeout(() => {
                const dx = star.x - blackHole.x;
                const dy = star.y - blackHole.y;
                const dist = Math.max(1, Math.hypot(dx, dy));
                const angle = Math.atan2(dy, dx) + (Math.random() - 0.5) * 0.8;
                // Increase speed multiplier for further fling
                const speed = 18 + Math.random() * 8; // was 6 + Math.random() * 5
                star.vx = Math.cos(angle) * speed;
                star.vy = Math.sin(angle) * speed;
                star.isOrbiting = false;
                star.isUserOrbiting = false;
            }, delay);
        });
    }


    if (currentTime >= 70 && !window.dimension1ActivatedAt70 && !dimensionLocked) {
        window.dimension1ActivatedAt70 = true;
        currentDimension = 'dimension1';
        isAltDimension = false;
        chaosProgress = 0;
        warpPhase = 0;
        altDimensionActivatedAt = null;
        dimensionMultiplier = 1;
        document.body.style.boxShadow = 'none';
        blackHole.speed = 1;

        // Trim back to normal star count
        stars = stars.slice(0, 25);
        console.log('Switched back to dimension1 at 70 seconds');
    }

 

    activeLyrics = activeLyrics.filter(word => {
        word.age += dt;
        word.x += word.vx * dt;
        word.y += word.vy * dt;
        return word.age < word.life;
    });
}

function drawLyrics(ctx) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    activeLyrics.forEach(word => {
        const t = word.age / word.life;

        if (word.isAstronomical) {
            // Phase 0-0.15: appear at normal size, normal spacing
            // Phase 0.15-0.5: letter spacing slowly expands
            // Phase 0.5-0.85: size grows huge
            // Phase 0.85-1.0: stabilize then fade
            const fadeIn  = Math.min(1, word.age / 0.4);
            const fadeOut = Math.max(0, 1 - (t - 0.88) / 0.12);
            const alpha   = fadeIn * fadeOut;

            // Letter spacing: 0 → 18px over phase 0.15–0.5
            const spacingT  = Math.max(0, Math.min(1, (t - 0.15) / 0.35));
            const letterSpacing = easeOutCubic(spacingT) * 18;

            // Size: starts at 28px, grows to 120px over phase 0.5–0.85
            const sizeT    = Math.max(0, Math.min(1, (t - 0.5) / 0.35));
            const fontSize = 28 + easeOutCubic(sizeT) * 92;

            ctx.save();
            ctx.font = `600 ${fontSize}px 'Segoe UI', sans-serif`;
            ctx.fillStyle = `rgba(${word.color}, ${0.9 * alpha})`;
            ctx.shadowBlur = 20 + sizeT * 40;
            ctx.shadowColor = `rgba(${word.color}, ${0.6 * alpha})`;

            // Manual letter spacing by drawing each character individually
            const letters = word.text.split('');
            const charWidths = letters.map(l => ctx.measureText(l).width);
            const totalWidth = charWidths.reduce((a, b) => a + b, 0) + letterSpacing * (letters.length - 1);
            let drawX = word.x - totalWidth / 2;

            letters.forEach((letter, i) => {
                ctx.fillText(letter, drawX + charWidths[i] / 2, word.y);
                drawX += charWidths[i] + letterSpacing;
            });

            ctx.restore();
            return;
        }

        // Normal lyric rendering
        const fadeIn  = Math.min(1, t * 3);
        const fadeOut = Math.max(0, 1 - (t - 0.6) * 1.4);
        const alpha   = Math.max(0, Math.min(1, fadeIn * fadeOut));
        const size    = 28 * word.scale * (currentDimension === 'dimension2' ? 1.05 : 1);

        const distorted = getDistortedPosition(word.x, word.y, blackHole);
        ctx.font = `600 ${size}px 'Segoe UI', sans-serif`;
        ctx.fillStyle = `rgba(${word.color}, ${0.7 * alpha})`;
        ctx.shadowBlur = 10;
        ctx.shadowColor = `rgba(${word.color}, ${0.5 * alpha})`;
        ctx.fillText(word.text, distorted.x, distorted.y);
    });

    ctx.restore();
}

// Draw blue and red stars in distance mode with swapping effect
function drawDistanceModeStars(ctx, dt) {
    if (!blueStarImage.complete || !redStarImage.complete) {
        return; // Wait for images to load
    }

    // Update swap progress smoothly
    const swapDuration = 0.6;
    if (distanceMode.swapProgress < 1) {
        distanceMode.swapProgress += dt / swapDuration;
    }

    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;
    const starSize = 120;

    // During fade out, move blue star back behind red and shrink offset
    const fadeOut = distanceMode.fadingOut ? easeOutCubic(Math.min(1, distanceMode.fadeOutProgress)) : 0;
    const blueAlphaMultiplier = 1 - fadeOut; // Blue star fades away
    const offsetX = distanceMode.offsetDistance * (1 - fadeOut); // Stars merge to center

    // Calculate positions - stars pass through each other
    const easeProgress = easeOutCubic(Math.min(1, distanceMode.swapProgress));

    // Blue star position (moves from left to right or vice versa)
    const blueX = distanceMode.blueInFront
        ? centerX - offsetX + (offsetX * 2 * easeProgress)
        : centerX - offsetX + (offsetX * 2 * (1 - easeProgress));

    // Red star position (moves from right to left or vice versa) 
    const redX = distanceMode.blueInFront
        ? centerX + offsetX - (offsetX * 2 * easeProgress)
        : centerX + offsetX - (offsetX * 2 * (1 - easeProgress));

    ctx.save();

    // Draw stars based on which is in front
    // Back star is drawn first (further back), front star last (on top)
    if (distanceMode.blueInFront) {
        // Red star in back
        ctx.globalAlpha = 0.6;
        ctx.drawImage(redStarImage, redX - starSize / 2, centerY - starSize / 2, starSize, starSize);

        // Blue star in front (fades during fade out)
        ctx.globalAlpha = 1.0 * blueAlphaMultiplier;
        ctx.drawImage(blueStarImage, blueX - starSize / 2, centerY - starSize / 2, starSize, starSize);
    } else {
        // Blue star in back (fades during fade out)
        ctx.globalAlpha = 0.6 * blueAlphaMultiplier;
        ctx.drawImage(blueStarImage, blueX - starSize / 2, centerY - starSize / 2, starSize, starSize);

        // Red star in front
        ctx.globalAlpha = 1.0;
        ctx.drawImage(redStarImage, redX - starSize / 2, centerY - starSize / 2, starSize, starSize);
    }

    ctx.restore();
}

// Initialize stars
let stars = [];
let backgroundStars = [];
let currentDimension = 'dimension1';
let dimensionMultiplier = 1;
let dimensionLocked = false; // Lock dimension after "reinvent" lyric
let gravityActive = false; // Gravity effect for "melt your love"
let gravityStartTime = 0; // When gravity effect started
let blackHole;
let timeline;
let isAltDimension = false;
const altDimensionStartTime = 34.5;
let warpPhase = 0;
let chaosProgress = 0;
let beatIntensity = 0;
let lastDeltaTime = 0;
let altDimensionActivatedAt = null;
let orbitPulseWaves = [];
let lyricPulseQueue = [];
let inDistanceMode = false;
let distanceModeStarPairs = []; // Array of star pairs for swapping
let lastDistancePulseTime = 0;

// ========== STAR DISPLAY MODE ==========
// 'normal' | 'dollar' | 'neonPink'
let starDisplayMode = 'normal';
let starDisplayTransition = 0; // 0..1 for smooth fade between modes
let starDisplayTransitionTarget = 0;
let starDisplayPrevMode = 'normal';
let distanceMode = {
    active: false,
    blueInFront: false,
    swapProgress: 0,
    offsetDistance: 80, // How far apart the stars are visually
    endTime: 56, // When distance mode ends (after last distance lyric at 55 + buffer)
    fadeOutProgress: 0, // 0 = fully visible, 1 = fully faded
    fadingOut: false,
    part: 1 // 1 = stars + ripples, 2 = ripples only (deeper)
};

// ========== NIGHTSHOT MODE ==========
let nightshotMode = {
    active: false,
    age: 0,
    life: 4.5, // duration in seconds
    fadeInDuration: 0.6,
    fadeOutDuration: 1.2,
    intensity: 0, // 0..1 smooth envelope
    dustParticles: [],
    noiseCanvas: null,
    noiseCtx: null,
    noiseFrame: 0
};

function initNightshotDust() {
    nightshotMode.dustParticles = [];
    for (let i = 0; i < 80; i++) {
        nightshotMode.dustParticles.push({
            x: Math.random() * canvas.width,
            y: Math.random() * canvas.height,
            size: 1 + Math.random() * 2.5,
            speedX: (Math.random() - 0.5) * 12,
            speedY: (Math.random() - 0.5) * 8,
            opacity: 0.15 + Math.random() * 0.35,
            flickerPhase: Math.random() * Math.PI * 2
        });
    }
}

function activateNightshot() {
    nightshotMode.active = true;
    nightshotMode.age = 0;
    nightshotMode.intensity = 0;
    initNightshotDust();

    // Create offscreen noise canvas
    if (!nightshotMode.noiseCanvas) {
        nightshotMode.noiseCanvas = document.createElement('canvas');
        nightshotMode.noiseCanvas.width = 128;
        nightshotMode.noiseCanvas.height = 128;
        nightshotMode.noiseCtx = nightshotMode.noiseCanvas.getContext('2d');
    }
    console.log('Nightshot mode activated');
}

function updateNightshotNoise() {
    const nCtx = nightshotMode.noiseCtx;
    const w = nightshotMode.noiseCanvas.width;
    const h = nightshotMode.noiseCanvas.height;
    const imageData = nCtx.createImageData(w, h);
    const data = imageData.data;

    for (let i = 0; i < data.length; i += 4) {
        const v = Math.random() * 255;
        data[i] = v;     // R
        data[i + 1] = v;  // G
        data[i + 2] = v;  // B
        data[i + 3] = 18; // Low alpha for subtle noise
    }
    nCtx.putImageData(imageData, 0, 0);
    nightshotMode.noiseFrame++;
}

function drawNightshotOverlay(ctx, dt) {
    if (!nightshotMode.active) return;

    nightshotMode.age += dt;

    // Compute smooth intensity envelope
    const t = nightshotMode.age;
    const life = nightshotMode.life;
    if (t < nightshotMode.fadeInDuration) {
        const p = t / nightshotMode.fadeInDuration;
        nightshotMode.intensity = p * p * (3 - 2 * p); // smoothstep in
    } else if (t > life - nightshotMode.fadeOutDuration) {
        const remaining = life - t;
        const p = Math.max(0, remaining / nightshotMode.fadeOutDuration);
        nightshotMode.intensity = p * p * (3 - 2 * p); // smoothstep out
    } else {
        nightshotMode.intensity = 1;
    }

    if (t >= life) {
        nightshotMode.active = false;
        nightshotMode.intensity = 0;
        console.log('Nightshot mode ended');
        return;
    }

    const intensity = nightshotMode.intensity;

    ctx.save();

    // 1. Desaturate the existing canvas
    ctx.filter = `grayscale(${Math.round(70 * intensity)}%)`;
    // Draw current canvas content back through the filter
    ctx.drawImage(canvas, 0, 0);
    ctx.filter = 'none';

    // 2. Subtle brightness flicker (1-2%) via slow sine wave
    const flicker = 1 + Math.sin(t * 3.7) * 0.015 * intensity;

    // 3. Green tint overlay
    ctx.globalAlpha = 0.12 * intensity * flicker;
    ctx.fillStyle = '#1aff3a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // 4. Animated noise layer
    if (nightshotMode.noiseCanvas) {
        updateNightshotNoise();
        ctx.globalAlpha = 0.08 * intensity;
        ctx.globalCompositeOperation = 'screen';
        // Tile the small noise canvas across the screen
        const nw = nightshotMode.noiseCanvas.width;
        const nh = nightshotMode.noiseCanvas.height;
        const scale = 4;
        for (let ny = 0; ny < canvas.height; ny += nh * scale) {
            for (let nx = 0; nx < canvas.width; nx += nw * scale) {
                ctx.drawImage(nightshotMode.noiseCanvas, nx, ny, nw * scale, nh * scale);
            }
        }
        ctx.globalCompositeOperation = 'source-over';
    }

    // 5. Dust particles (only visible in nightshot)
    ctx.globalAlpha = 1;
    nightshotMode.dustParticles.forEach(p => {
        p.x += p.speedX * dt;
        p.y += p.speedY * dt;
        p.flickerPhase += dt * 4;

        // Wrap around edges
        if (p.x < 0) p.x += canvas.width;
        if (p.x > canvas.width) p.x -= canvas.width;
        if (p.y < 0) p.y += canvas.height;
        if (p.y > canvas.height) p.y -= canvas.height;

        const dustFlicker = 0.5 + 0.5 * Math.sin(p.flickerPhase);
        const alpha = p.opacity * intensity * dustFlicker;

        ctx.fillStyle = `rgba(120, 255, 140, ${alpha})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
    });

    // 6. Vignette
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const maxR = Math.sqrt(cx * cx + cy * cy);
    const vignetteGrad = ctx.createRadialGradient(cx, cy, maxR * 0.35, cx, cy, maxR);
    vignetteGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vignetteGrad.addColorStop(0.7, `rgba(0, 10, 0, ${0.15 * intensity})`);
    vignetteGrad.addColorStop(1, `rgba(0, 5, 0, ${0.55 * intensity})`);
    ctx.globalAlpha = 1;
    ctx.fillStyle = vignetteGrad;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.restore();
}
// ========== END NIGHTSHOT MODE ==========

// ======== Mirror Mode =========
let mirrorMode = {
    active: false,
    age: 0,
    life: 5.0,           // total duration in seconds
    fadeInDuration: 0.8,
    fadeOutDuration: 1.2,
    intensity: 0          // 0..1 smooth envelope
};

function activateMirrorMode() {
    mirrorMode.active = true;
    mirrorMode.age = 0;
    mirrorMode.intensity = 0;
    console.log('Mirror mode activated');
}

function drawMirrorEffect(ctx, dt) {
    if (!mirrorMode.active) return;

    mirrorMode.age += dt;
    const t = mirrorMode.age;
    const life = mirrorMode.life;

    // Compute smooth intensity envelope (smoothstep fade in/out)
    if (t < mirrorMode.fadeInDuration) {
        const p = t / mirrorMode.fadeInDuration;
        mirrorMode.intensity = p * p * (3 - 2 * p);
    } else if (t > life - mirrorMode.fadeOutDuration) {
        const remaining = life - t;
        const p = Math.max(0, remaining / mirrorMode.fadeOutDuration);
        mirrorMode.intensity = p * p * (3 - 2 * p);
    } else {
        mirrorMode.intensity = 1;
    }

    if (t >= life) {
        mirrorMode.active = false;
        mirrorMode.intensity = 0;
        console.log('Mirror mode ended');
        return;
    }

    const intensity = mirrorMode.intensity;
    const w = canvas.width;
    const h = canvas.height;
    const halfW = Math.floor(w / 2);

    ctx.save();

    // Grab the right half of the current canvas
    const halfImage = ctx.getImageData(halfW, 0, w - halfW, h);

    // Draw into a temp canvas so we can flip it
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = w - halfW;
    tempCanvas.height = h;
    const tempCtx = tempCanvas.getContext('2d');
    tempCtx.putImageData(halfImage, 0, 0);

    // Draw the flipped right-half over the left half, blended by intensity
    ctx.globalAlpha = intensity;
    ctx.save();
    ctx.translate(halfW, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(tempCanvas, 0, 0);
    ctx.restore();

    // Subtle breathing wobble on the mirror seam
    const wobble = Math.sin(mirrorMode.age * 3.5) * 2 * intensity;
    ctx.globalAlpha = intensity * 0.15;
    ctx.fillStyle = 'rgba(180, 210, 255, 1)';
    ctx.fillRect(halfW - 1 + wobble, 0, 2, h);

    ctx.restore();
}

function createStars(count = 50) {
    stars = [];
    for (let i = 0; i < count; i++) {
        const x = Math.random() * (canvas.width - 100) + 50;
        const y = Math.random() * (canvas.height - 100) + 50;
        stars.push(new Star(x, y));
    }
}

createStars();

// Create black hole
blackHole = new BlackHole(canvas.width - 100, canvas.height - 100);

// Create timeline (positioned below black hole)
timeline = new Timeline(canvas.height / 2 + 280);

// Mouse/Touch event handlers
let draggingStarIndex = -1;

function getPointerPosition(e) {
    const rect = canvas.getBoundingClientRect();
    if (e.touches) {
        return {
            x: e.touches[0].clientX - rect.left,
            y: e.touches[0].clientY - rect.top
        };
    }
    return {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top
    };
}

function handlePointerDown(e) {
    const pos = getPointerPosition(e);

    if (isShiftHeld || e.shiftKey) {
        e.preventDefault();
        // Find clicked star (check both regular and background stars)
        let clickedStar = null;
        const allStars = [...stars, ...backgroundStars];

        for (let i = allStars.length - 1; i >= 0; i--) {
            if (allStars[i].contains(pos.x, pos.y)) {
                clickedStar = allStars[i];
                break;
            }
        }

        if (clickedStar) {
            // If there's a previous star, draw a line
            if (lastSelectedStar && lastSelectedStar !== clickedStar) {
                const line = new ConstellationLine(lastSelectedStar, clickedStar);
                constellationLines.push(line);
                console.log('Created constellation line:', constellationLines.length);
            }
            lastSelectedStar = clickedStar;
            console.log('Selected star for constellation');
        } else {
            // Clicked empty space - end constellation chain
            lastSelectedStar = null;
            console.log('Ended constellation chain');
        }
        return; // Don't start dragging when Shift is held
    }

    // Normal click behavior (dragging)
    e.preventDefault();
    for (let i = stars.length - 1; i >= 0; i--) {
        if (stars[i].contains(pos.x, pos.y)) {
            stars[i].startDrag(pos.x, pos.y);
            draggingStarIndex = i;
            canvas.style.cursor = 'grabbing';
            break;
        }
    }
}

function handlePointerMove(e) {
    const pos = getPointerPosition(e);

    if (draggingStarIndex !== -1) {
        e.preventDefault();
        stars[draggingStarIndex].drag(pos.x, pos.y);
    } else {
        let hovering = false;
        for (let i = stars.length - 1; i >= 0; i--) {
            if (stars[i].contains(pos.x, pos.y)) {
                hovering = true;
                break;
            }
        }
        canvas.style.cursor = hovering ? 'grab' : 'default';
    }
}

function handlePointerUp(e) {
    if (draggingStarIndex !== -1) {
        const star = stars[draggingStarIndex];
        star.release();
        star.setUserOrbit(blackHole);
        draggingStarIndex = -1;
        canvas.style.cursor = 'default';
    }
}

canvas.addEventListener('mousedown', handlePointerDown);
canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    hasPointerMoved = true;
    targetMouseX = mx;
    targetMouseY = my;

    // Handle drag and hover cursor
    handlePointerMove(e);
});
canvas.addEventListener('mouseup', handlePointerUp);
canvas.addEventListener('mouseleave', handlePointerUp);

canvas.addEventListener('touchstart', handlePointerDown);
canvas.addEventListener('touchmove', handlePointerMove);
canvas.addEventListener('touchend', handlePointerUp);
canvas.addEventListener('touchcancel', handlePointerUp);

// Track Shift key for constellation drawing
window.addEventListener('keydown', (e) => {
    if (e.key === 'Shift') {
        isShiftHeld = true;
    }
});

window.addEventListener('keyup', (e) => {
    if (e.key === 'Shift') {
        isShiftHeld = false;
        lastSelectedStar = null; // End constellation chain
    }
});

canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;

    // Track current mouse position for parallax
    hasPointerMoved = true;
    targetMouseX = mx;
    targetMouseY = my;
});

// Collision detection and bounce
let collisionCooldowns = new Map();

function checkCollisions() {
    const collisionDistance = 35;
    const cooldownTime = 2000;
    const now = Date.now();

    // Only check collisions for regular stars (exclude background stars for performance)
    // Background stars don't need collision detection since they're decorative

    for (let i = 0; i < stars.length; i++) {
        for (let j = i + 1; j < stars.length; j++) {
            const distance = stars[i].getDistance(stars[j]);
            const pairKey = `${i}-${j}`;

            const lastCollision = collisionCooldowns.get(pairKey) || 0;
            if (now - lastCollision < cooldownTime) {
                continue;
            }

            if (distance < collisionDistance) {
                const dx = stars[j].x - stars[i].x;
                const dy = stars[j].y - stars[i].y;
                const dist = Math.max(1, Math.sqrt(dx * dx + dy * dy));
                const nx = dx / dist;
                const ny = dy / dist;

                // Relative velocity
                const dvx = stars[j].vx - stars[i].vx;
                const dvy = stars[j].vy - stars[i].vy;
                const dvn = dvx * nx + dvy * ny;

                // Bounce with some energy retention
                const bounceFactor = 0.7;
                stars[i].vx += dvn * nx * bounceFactor;
                stars[i].vy += dvn * ny * bounceFactor;
                stars[j].vx -= dvn * nx * bounceFactor;
                stars[j].vy -= dvn * ny * bounceFactor;

                // Separate stars to prevent overlap
                const overlap = collisionDistance - distance;
                stars[i].x -= nx * overlap * 0.5;
                stars[i].y -= ny * overlap * 0.5;
                stars[j].x += nx * overlap * 0.5;
                stars[j].y += ny * overlap * 0.5;

                collisionCooldowns.set(pairKey, now);
            }
        }
    }
}

function drawUserOrbits(ctx) {
    if (!blackHole) return;
    const color = isAltDimension
        ? 'rgba(255, 140, 120, 0.45)'
        : (currentDimension === 'dimension2'
            ? 'rgba(140, 190, 240, 0.35)'
            : 'rgba(170, 210, 255, 0.25)');
    ctx.save();
    ctx.translate(blackHole.x, blackHole.y);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.shadowBlur = 6;
    ctx.shadowColor = color;

    stars.forEach(star => {
        if (!star.isUserOrbiting) return;
        const wobble = isAltDimension
            ? Math.sin(warpPhase + star.orbitRadiusX * 0.02) * 3
            : 0;
        ctx.beginPath();
        ctx.ellipse(
            0,
            0,
            star.orbitRadiusX + wobble,
            star.orbitRadiusY - wobble,
            0,
            0,
            Math.PI * 2
        );
        ctx.stroke();
    });

    ctx.restore();
}

function updateBeatIntensity(audioData) {
    if (!audioData || audioData.length === 0) {
        beatIntensity = 0;
        return;
    }
    let bassSum = 0;
    const bassRange = Math.floor(bufferLength * 0.12);
    for (let i = 0; i < bassRange; i++) {
        bassSum += audioData[i];
    }
    const bassAverage = bassSum / bassRange;
    beatIntensity = lerp(beatIntensity, bassAverage / 255, 0.15);
}

function updateOrbitPulseWaves(dt) {
    if (!isAltDimension || chaosProgress <= 0) {
        orbitPulseWaves = [];
        return;
    }

    if (Math.random() < 0.004 * (0.4 + beatIntensity) * chaosProgress) {
        const sourceStar = stars[Math.floor(Math.random() * stars.length)];
        if (sourceStar) {
            orbitPulseWaves.push({
                x: sourceStar.x,
                y: sourceStar.y,
                age: 0,
                life: 0.6,
                radius: 120 + Math.random() * 80,
                strength: 1.2 + Math.random() * 1.2
            });
        }
    }

    orbitPulseWaves = orbitPulseWaves.filter(wave => {
        wave.age += dt;
        const t = Math.min(1, wave.age / wave.life);
        const ease = easeOutCubic(1 - t);

        stars.forEach(star => {
            if (!star.isOrbiting && !star.isUserOrbiting) return;
            const dx = star.x - wave.x;
            const dy = star.y - wave.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist > wave.radius || dist < 1) return;
            const force = (1 - dist / wave.radius) * wave.strength * ease;
            star.pulseOffsetTarget += force * 4;
        });

        return wave.age < wave.life;
    });
}

// Constellation Line class for drawing connections between stars
class ConstellationLine {
    constructor(star1, star2) {
        this.star1 = star1;
        this.star2 = star2;
        this.opacity = 0;
        this.age = 0;
        this.fadeInDuration = 0.3; // 0.3 seconds to fade in
        this.holdDuration = 3; // Hold at full opacity for 3 seconds
        this.fadeOutDuration = 2; // 2 seconds to fade out
        this.totalLife = this.fadeInDuration + this.holdDuration + this.fadeOutDuration;
    }

    update(dt) {
        this.age += dt;

        if (this.age < this.fadeInDuration) {
            // Fade in
            this.opacity = this.age / this.fadeInDuration;
        } else if (this.age < this.fadeInDuration + this.holdDuration) {
            // Hold at full opacity
            this.opacity = 1;
        } else if (this.age < this.totalLife) {
            // Fade out
            const fadeProgress = (this.age - this.fadeInDuration - this.holdDuration) / this.fadeOutDuration;
            this.opacity = 1 - fadeProgress;
        } else {
            this.opacity = 0;
        }
    }

    draw(ctx) {
        if (this.opacity <= 0) return;

        // Get current positions (in case stars moved)
        const x1 = this.star1.x;
        const y1 = this.star1.y;
        const x2 = this.star2.x;
        const y2 = this.star2.y;

        // Use currentDimension instead of getDimensionBlend
        const isOrange = currentDimension === 'dimension2';
        const r = isAltDimension ? 255 : (isOrange ? 140 : 150);
        const g = isAltDimension ? 150 : (isOrange ? 190 : 200);
        const b = isAltDimension ? 120 : (isOrange ? 240 : 255);

        ctx.save();
        ctx.strokeStyle = `rgba(${r}, ${g}, ${b}, ${this.opacity * 0.6})`;
        ctx.lineWidth = 2;
        ctx.shadowBlur = 8;
        ctx.shadowColor = `rgba(${r}, ${g}, ${b}, ${this.opacity * 0.8})`;

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.stroke();

        ctx.restore();
    }

    isDead() {
        return this.age >= this.totalLife;
    }
}

function triggerExplosion(x, y) {
    explosionSound.currentTime = 0;
    explosionSound.volume = 0.5;
    explosionSound.play().catch(() => {
        console.log('No explosion sound loaded yet');
    });

    console.log(`Collision at (${x}, ${y})`);
}

function triggerDrips() {
    const count = 8 + Math.floor(Math.random() * 6); // 8-13 drips
    for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2; // Full 360° spread
const speed = 60 + Math.random() * 140;
        const size = 4 + Math.random() * 6;
        drips.push({
            x: blackHole.x,
            y: blackHole.y,
            vx: Math.cos(angle) * speed * (Math.random() > 0.5 ? 1 : -1),
            vy: Math.sin(angle) * speed,
            gravity: 180 + Math.random() * 120,
            size,
            currentSize: size,
            age: 0,
            life: 1.8 + Math.random() * 1.2,
            trail: [], // stores past positions for liquid trail
            splattered: false,
            splatX: 0,
            splatY: 0,
            splatAge: 0,
            splatLife: 0.8,
            splatRadius: size * (2 + Math.random() * 2)
        });
    }
}

function triggerAstronomical() {
    camera.targetZoom = 0.55;
    camera.targetFov = 2;
    camera.targetTimeScale = 0.4;

    // Spawn extra stars for the scale reveal
    for (let i = 0; i < 100; i++) {
        const x = Math.random() * (canvas.width - 100) + 50;
        const y = Math.random() * (canvas.height - 100) + 50;
        const s = new Star(x, y);
        s.opacity = 0;
        s.isRespawning = true;
        stars.push(s);
    }

    // Ease back to normal after 4 seconds
    setTimeout(() => {
        camera.targetZoom = 1;
        camera.targetFov = 1;
        camera.targetTimeScale = 1;
    }, 4000);
}

function triggerLockBurst() {
    puzzleBursts.push({
        x: blackHole.x,
        y: blackHole.y,
        vx: 0,
        vy: 0,
        age: 0,
        life: 2.5,
        scale: 1.2,
        rotation: 0,
        spin: 0,
        isLock: true
    });
}

let drips = [];


// ========== HOVER CONSTELLATION SYSTEM ==========
const constellationHover = {
    // Spatial grid for O(1) neighbor lookup
    grid: new Map(),
    cellSize: 120, // px — tune to max connection distance

    // Mouse velocity tracking
    mouseVelX: 0,
    mouseVelY: 0,
    prevMouseX: 0,
    prevMouseY: 0,
    calmness: 0, // 0 = frantic, 1 = perfectly still

    // Active links: Map keyed by "idA-idB" → { starA, starB, opacity, target }
    links: new Map(),

    // Give every star a stable id on first use
    _ensureId(star) {
        if (star._cid === undefined) star._cid = Math.random().toString(36).slice(2);
        return star._cid;
    },

    linkKey(a, b) {
        const ia = this._ensureId(a), ib = this._ensureId(b);
        return ia < ib ? `${ia}-${ib}` : `${ib}-${ia}`;
    },

    // Rebuild spatial grid from current star positions
    buildGrid(starList) {
        this.grid.clear();
        for (const star of starList) {
            const cx = Math.floor(star.x / this.cellSize);
            const cy = Math.floor(star.y / this.cellSize);
            const key = `${cx},${cy}`;
            if (!this.grid.has(key)) this.grid.set(key, []);
            this.grid.get(key).push(star);
        }
    },

    // Return candidate neighbors from the 3×3 grid cells around (x,y)
    candidates(x, y) {
        const cx = Math.floor(x / this.cellSize);
        const cy = Math.floor(y / this.cellSize);
        const out = [];
        for (let dx = -1; dx <= 1; dx++) {
            for (let dy = -1; dy <= 1; dy++) {
                const cell = this.grid.get(`${cx + dx},${cy + dy}`);
                if (cell) out.push(...cell);
            }
        }
        return out;
    },

    // Update velocity + calmness from current mouse position
    updateMouse(mx, my, dt) {
        const dvx = (mx - this.prevMouseX) / Math.max(dt, 0.001);
        const dvy = (my - this.prevMouseY) / Math.max(dt, 0.001);
        // Smooth velocity
        this.mouseVelX = lerp(this.mouseVelX, dvx, 0.2);
        this.mouseVelY = lerp(this.mouseVelY, dvy, 0.2);
        this.prevMouseX = mx;
        this.prevMouseY = my;

        const speed = Math.hypot(this.mouseVelX, this.mouseVelY);
        // calmness = 1 when speed < 40px/s, fades to 0 at 400px/s
        const targetCalmness = Math.max(0, 1 - speed / 1800);
        this.calmness = lerp(this.calmness, targetCalmness, 0.08);
    },

    // Decide which links should be active given current mouse position
    updateLinks(mx, my, starList, dt) {
        if (starList.length === 0) return;

        this.buildGrid(starList);
        const nearby = this.candidates(mx, my);
        const maxDist = this.cellSize;
        const maxDist2 = maxDist * maxDist;
        const maxNeighbors = 3;

        // Sort nearby stars by distance to mouse, pick closest handful
        const withDist = nearby
            .map(s => ({ star: s, d2: (s.x - mx) ** 2 + (s.y - my) ** 2 }))
            .filter(o => o.d2 < maxDist2 * 4)
            .sort((a, b) => a.d2 - b.d2)
            .slice(0, 8); // work set

        // For each star in work set, find its nearest neighbors in the set
        const wantedKeys = new Set();
        for (let i = 0; i < withDist.length; i++) {
            const sa = withDist[i].star;
            // collect distances to every other star in work set
            const neighbors = [];
            for (let j = 0; j < withDist.length; j++) {
                if (i === j) continue;
                const sb = withDist[j].star;
                const d2 = (sa.x - sb.x) ** 2 + (sa.y - sb.y) ** 2;
                if (d2 < maxDist2) neighbors.push({ star: sb, d2 });
            }
            neighbors.sort((a, b) => a.d2 - b.d2);
            for (let k = 0; k < Math.min(maxNeighbors, neighbors.length); k++) {
                wantedKeys.add(this.linkKey(sa, neighbors[k].star));
                // Upsert link
                const key = this.linkKey(sa, neighbors[k].star);
                if (!this.links.has(key)) {
                    this.links.set(key, { starA: sa, starB: neighbors[k].star, opacity: 0 });
                }
            }
        }

        // Fade in wanted links, fade out unwanted ones
        for (const [key, link] of this.links) {
            const isWanted = wantedKeys.has(key);
            const targetOpacity = isWanted ? this.calmness * 0.55 : 0;
            link.opacity = lerp(link.opacity, targetOpacity, isWanted ? 0.12 : 0.05);
            if (link.opacity < 0.005) this.links.delete(key);
        }
    },

    draw(ctx) {
        if (this.links.size === 0 || this.calmness < 0.005) return;
        ctx.save();

        for (const link of this.links.values()) {
            if (link.opacity < 0.005) continue;

            const ax = link.starA.x, ay = link.starA.y;
            const bx = link.starB.x, by = link.starB.y;

            // Distance-based dimming — closer = brighter
            const dist = Math.hypot(bx - ax, by - ay);
            const distFade = Math.max(0, 1 - dist / this.cellSize);
            const finalAlpha = link.opacity * distFade;
            if (finalAlpha < 0.005) continue;

            // Color matches current dimension/alt state
            const rgb = isAltDimension
                ? '255, 160, 130'
                : currentDimension === 'dimension2'
                    ? '140, 200, 255'
                    : '200, 225, 255';

            // Subtle gradient line — brighter at midpoint
            const grad = ctx.createLinearGradient(ax, ay, bx, by);
            grad.addColorStop(0,   `rgba(${rgb}, ${finalAlpha * 0.4})`);
            grad.addColorStop(0.5, `rgba(${rgb}, ${finalAlpha})`);
            grad.addColorStop(1,   `rgba(${rgb}, ${finalAlpha * 0.4})`);

            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.lineTo(bx, by);
            ctx.strokeStyle = grad;
            ctx.lineWidth = 1 + finalAlpha * 1.2;
            ctx.shadowBlur = 6 * finalAlpha;
            ctx.shadowColor = `rgba(${rgb}, ${finalAlpha * 0.5})`;
            ctx.stroke();

            // Tiny dot at midpoint for star-map feel
            const mx2 = (ax + bx) / 2, my2 = (ay + by) / 2;
            ctx.beginPath();
            ctx.arc(mx2, my2, 1.2 * finalAlpha, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(${rgb}, ${finalAlpha * 0.6})`;
            ctx.fill();
        }

        ctx.shadowBlur = 0;
        ctx.restore();
    }
};
// ========== END HOVER CONSTELLATION SYSTEM ==========



// Particle system for explosions
let particles = [];
let nebulaImage = null;

// Special lyric effects
let questionMarks = [];
let puzzleBursts = [];

// Constellation drawing
let constellationLines = [];
let lastSelectedStar = null;
let isShiftHeld = false;

// Color palettes for particle explosions
const colorPalettes = [
    { name: 'purple-pink-magenta', colors: ['#ff1493', '#ff69b4', '#da70d6', '#ba55d3', '#9370db'] },
    { name: 'blue-green-teal', colors: ['#00d4ff', '#00bfff', '#1e90ff', '#00ced1', '#20b2aa'] },
    { name: 'soft-blue', colors: ['#7fb3ff', '#8fc9ff', '#a6dbff', '#7faee6', '#9ecbff'] },
    { name: 'rainbow', colors: ['#ff0000', '#ff7f00', '#ffff00', '#00ff00', '#0000ff', '#4b0082', '#8b00ff'] }
];

// Particle class for colored explosions
class ColoredParticle {
    constructor(x, y, color, angle = null, speedMultiplier = 1) {
        this.x = x;
        this.y = y;
        this.color = color;
        const finalAngle = angle !== null ? angle : Math.random() * Math.PI * 2;
        const dimMultiplier = currentDimension === 'dimension2' ? 1.5 : 1;
        const speed = (Math.random() * 6 + 2) * speedMultiplier * dimMultiplier; // Variable speed
        this.vx = Math.cos(finalAngle) * speed;
        this.vy = Math.sin(finalAngle) * speed;
        this.life = 1;
        this.decay = Math.random() * 0.015 + 0.008;
        this.size = Math.random() * 5 + 3;
    }

    update() {
        this.x += this.vx;
        this.y += this.vy;
        this.vx *= 0.94;
        this.vy *= 0.94;
        this.life -= this.decay;
    }

    draw(ctx) {
        const distorted = getDistortedPosition(this.x, this.y, blackHole);
        const radius = Math.max(0.1, this.size * this.life);
        ctx.fillStyle = this.color;
        ctx.globalAlpha = this.life * 0.8;
        ctx.beginPath();
        ctx.arc(distorted.x, distorted.y, radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
    }

    isDead() {
        return this.life <= 0;
    }
}



function createExplosionParticles(x, y) {
    // Pick a random color palette
    const palette = colorPalettes[Math.floor(Math.random() * colorPalettes.length)];
    const particleCount = currentDimension === 'dimension2' ? 40 : 30;

    // Random pattern selection
    const patterns = ['burst', 'ring', 'eye', 'spiral'];
    const pattern = patterns[Math.floor(Math.random() * patterns.length)];

    if (pattern === 'burst') {
        // Traditional burst in all directions with varying speeds
        for (let i = 0; i < particleCount; i++) {
            const color = palette.colors[Math.floor(Math.random() * palette.colors.length)];
            const angle = (Math.PI * 2 * i) / particleCount + (Math.random() - 0.5) * 0.5;
            const speedVariation = 0.5 + Math.random() * 1.5; // 0.5x to 2x speed
            particles.push(new ColoredParticle(x, y, color, angle, speedVariation));
        }
    }
    else if (pattern === 'ring') {
        // Particles form a perfect ring
        for (let i = 0; i < particleCount; i++) {
            const color = palette.colors[Math.floor(Math.random() * palette.colors.length)];
            const angle = (Math.PI * 2 * i) / particleCount;
            particles.push(new ColoredParticle(x, y, color, angle, 1.2));
        }
    }
    else if (pattern === 'eye') {
        // Eye shape - two rings of particles
        const halfCount = Math.floor(particleCount / 2);

        // Top eyelid
        for (let i = 0; i < halfCount; i++) {
            const color = palette.colors[Math.floor(Math.random() * palette.colors.length)];
            const angle = Math.PI * (i / halfCount);
            particles.push(new ColoredParticle(x, y, color, angle, 1.1));
        }

        // Bottom eyelid
        for (let i = 0; i < halfCount; i++) {
            const color = palette.colors[Math.floor(Math.random() * palette.colors.length)];
            const angle = Math.PI + Math.PI * (i / halfCount);
            particles.push(new ColoredParticle(x, y, color, angle, 1.1));
        }
    }
    else if (pattern === 'spiral') {
        // Spiral pattern with varying speeds
        for (let i = 0; i < particleCount; i++) {
            const color = palette.colors[Math.floor(Math.random() * palette.colors.length)];
            const angle = (Math.PI * 2 * i) / particleCount + (i / particleCount) * Math.PI * 2;
            const speedVariation = (i / particleCount) * 1.5 + 0.5; // Speed increases along spiral
            particles.push(new ColoredParticle(x, y, color, angle, speedVariation));
        }
    }
}

// Spawn a burst of question marks from the black hole
function triggerQuestionMarks(count = 120) {
    for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 140 + Math.random() * 180;
        questionMarks.push({
            x: blackHole.x,
            y: blackHole.y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            age: 0,
            life: 2,
            size: 18 + Math.random() * 18,
            rotation: (Math.random() - 0.5) * 0.6
        });
    }
}

// Launch the puzzle image outward from the black hole
function triggerPuzzleBurst() {
    // Create a single puzzle sprite
    const count = 1;
    for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 90 + Math.random() * 140;
        puzzleBursts.push({
            x: blackHole.x,
            y: blackHole.y,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            age: 0,
            life: 2,
            scale: 0.5 + Math.random() * 0.3,
            rotation: (Math.random() - 0.5) * 0.8,
            spin: (Math.random() - 0.5) * 0.4
        });
    }
}

// ========== SPACETIME RIPPLE SYSTEM ==========
let spacetimeRipples = [];

class SpacetimeRipple {
    constructor(x, y, intensity, deep = false) {
        this.x = x;
        this.y = y;
        this.age = 0;
        this.deep = deep;
        this.life = deep ? 3.5 : 2.5; // deeper ripples linger longer
        this.maxRadius = Math.max(canvas.width, canvas.height) * (deep ? 1.0 : 0.8);
        this.frequency = deep ? 0.015 : 0.025; // lower freq = broader, heavier waves
        this.speed = deep ? 200 : 280; // slower expansion for weight
        this.amplitude = (deep ? 8 : 5) * intensity; // stronger displacement
        this.intensity = intensity;
    }

    update(dt) {
        this.age += dt;
    }

    /** Return displacement at world position (px, py) */
    displacementAt(px, py) {
        const dx = px - this.x;
        const dy = py - this.y;
        const dist = Math.sqrt(dx * dx + dy * dy);

        const wavefront = this.age * this.speed;
        // Only affect area behind the expanding wavefront
        if (dist > wavefront + 60) return { dx: 0, dy: 0, light: 0 };

        const t = this.age / this.life;
        const fadeEnvelope = Math.max(0, 1 - t);
        // Gaussian-ish falloff around the wavefront
        const distFromFront = dist - wavefront;
        const ringWidth = 120 + wavefront * 0.3;
        const ringFalloff = Math.exp(-(distFromFront * distFromFront) / (ringWidth * ringWidth));

        const wave = Math.sin(dist * this.frequency - this.age * 6) * this.amplitude * fadeEnvelope * ringFalloff;

        // Radial displacement direction
        const angle = Math.atan2(dy, dx);
        return {
            dx: Math.cos(angle) * wave,
            dy: Math.sin(angle) * wave,
            light: wave / this.amplitude * fadeEnvelope * ringFalloff // -1..1 for neumorphic shading
        };
    }

    isDead() {
        return this.age >= this.life;
    }
}

function spawnSpacetimeRipple(intensity, deep = false) {
    spacetimeRipples.push(new SpacetimeRipple(
        canvas.width / 2,
        canvas.height / 2,
        intensity,
        deep
    ));
}

function updateSpacetimeRipples(dt) {
    spacetimeRipples = spacetimeRipples.filter(r => {
        r.update(dt);
        return !r.isDead();
    });
}

/** Sum displacement from all active ripples at a point */
function totalRippleDisplacement(px, py) {
    let totalDx = 0, totalDy = 0, totalLight = 0;
    for (const ripple of spacetimeRipples) {
        const d = ripple.displacementAt(px, py);
        totalDx += d.dx;
        totalDy += d.dy;
        totalLight += d.light;
    }
    return { dx: totalDx, dy: totalDy, light: Math.max(-1, Math.min(1, totalLight)) };
}

function drawSpacetimeRipples(ctx) {
    if (spacetimeRipples.length === 0) return;

    ctx.save();

    for (const ripple of spacetimeRipples) {
        const cx = ripple.x;
        const cy = ripple.y;
        const wavefront = ripple.age * ripple.speed;
        const t = ripple.age / ripple.life;
        const fadeEnvelope = Math.max(0, 1 - t);

        // Smoothstep ease-in over first 0.6s
        const easeIn = ripple.age < 0.6
            ? (ripple.age / 0.6) * (ripple.age / 0.6) * (3 - 2 * (ripple.age / 0.6))
            : 1;
        const envelope = fadeEnvelope * easeIn;
        if (envelope < 0.005) continue;

        // Concentric neumorphic rings — no shadowBlur for performance
        const ringSpacing = ripple.deep ? 60 : 70;
        const maxRings = Math.ceil(wavefront / ringSpacing) + 1;
        // Light source: top-left
        const lightAngle = -Math.PI * 0.75; // 135° (top-left)
        const offsetMag = ripple.deep ? 4 : 3;

        for (let i = 1; i < maxRings; i++) {
            const baseRadius = i * ringSpacing;
            if (baseRadius > wavefront + 40 || baseRadius < 10) continue;

            // Falloff near wavefront
            const distFromFront = baseRadius - wavefront;
            const falloffWidth = 130 + wavefront * 0.25;
            const ringFalloff = Math.exp(-(distFromFront * distFromFront) / (falloffWidth * falloffWidth));

            const wave = Math.sin(baseRadius * ripple.frequency - ripple.age * 6);
            const strength = Math.abs(wave) * ringFalloff * envelope * ripple.intensity;
            if (strength < 0.02) continue;

            const radius = Math.max(4, baseRadius + wave * ripple.amplitude * ringFalloff * envelope);
            const raised = wave > 0;
            const off = offsetMag * strength;
            const lx = Math.cos(lightAngle) * off;
            const ly = Math.sin(lightAngle) * off;

            // Ring line width — thicker = more visible
            const lw = (ripple.deep ? 6 : 4) * (0.5 + strength * 0.5);

            if (ripple.deep) {
                // ---- Deep (part 2): indigo/violet ----
                // Light arc (top-left offset)
                ctx.beginPath();
                ctx.arc(cx + lx, cy + ly, radius, 0, Math.PI * 2);
                ctx.lineWidth = lw;
                ctx.strokeStyle = raised
                    ? `rgba(20, 16, 25, ${0.58 * strength})`
                    : `rgba(32, 26, 40, ${0.48 * strength})`;
                ctx.stroke();

                // Shadow arc (bottom-right offset)
                ctx.beginPath();
                ctx.arc(cx - lx, cy - ly, radius, 0, Math.PI * 2);
                ctx.lineWidth = lw;
                ctx.strokeStyle = raised
                    ? `rgba(20, 5, 50, ${0.4 * strength})`
                    : `rgba(14, 12, 18, ${0.5 * strength})`;
                ctx.stroke();

                // Body ring (center, subtle fill)
                ctx.beginPath();
                ctx.arc(cx, cy, radius, 0, Math.PI * 2);
                ctx.lineWidth = lw * 0.6;
                ctx.strokeStyle = `rgba(20, 5, 50, ${0.12 * strength})`;
                ctx.stroke();
            } else {
                // ---- Normal (part 1): soft cool white/gray ----
                // Light arc
                ctx.beginPath();
                ctx.arc(cx + lx, cy + ly, radius, 0, Math.PI * 2);
                ctx.lineWidth = lw;
                ctx.strokeStyle = raised
                    ? `rgba(20, 5, 50, ${0.6 * strength})`
                    : `rgba(14, 12, 18, ${0.2 * strength})`;
                ctx.stroke();

                // Shadow arc
                ctx.beginPath();
                ctx.arc(cx - lx, cy - ly, radius, 0, Math.PI * 2);
                ctx.lineWidth = lw;
                ctx.strokeStyle = raised
                    ? `rgba(0, 0, 40, ${0.18 * strength})`
                    : `rgba(14, 12, 18, ${0.55 * strength})`;
                ctx.stroke();

                // Body ring
                ctx.beginPath();
                ctx.arc(cx, cy, radius, 0, Math.PI * 2);
                ctx.lineWidth = lw * 0.5;
                ctx.strokeStyle = `rgba(20, 5, 50, ${0.08 * strength})`;
                ctx.stroke();
            }
        }
    }

    ctx.restore();
}
// ========== END SPACETIME RIPPLE SYSTEM ==========

// Trigger star swaps for distance mode
function triggerStarSwaps() {
    if (distanceMode.active) {
        const isDeep = distanceMode.part === 2;

        if (!isDeep) {
            // Part 1: swap stars + normal ripple
            distanceMode.blueInFront = !distanceMode.blueInFront;
            distanceMode.swapProgress = 0;
        }

        // Spawn ripple — deeper variant for part 2
        spawnSpacetimeRipple(0.8 + beatIntensity * 0.6, isDeep);
    }
}

// Animation loop
let lastTimestamp = null;

function animate(timestamp) {
    if (lastTimestamp === null) lastTimestamp = timestamp;
    const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
    lastTimestamp = timestamp;
    lastDeltaTime = dt;

    camera.zoom += (camera.targetZoom - camera.zoom) * 0.018;
    camera.fov += (camera.targetFov - camera.fov) * 0.018;
    camera.timeScale += (camera.targetTimeScale - camera.timeScale) * 0.025;
    const dilatedDt = dt * camera.timeScale;

    // Smooth mouse position for parallax
    mouseX += (targetMouseX - mouseX) * 0.1;
    mouseY += (targetMouseY - mouseY) * 0.1;

    // Update constellation hover system
    constellationHover.updateMouse(mouseX, mouseY, dt);
    constellationHover.updateLinks(mouseX, mouseY, stars, dt);

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const centerX = canvas.width / 2;
    const centerY = canvas.height / 2;

    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.scale(camera.zoom * camera.fov, camera.zoom * camera.fov);
    ctx.translate(-centerX, -centerY);

    // Update and draw spacetime ripples (behind everything)
    updateSpacetimeRipples(dilatedDt);
    if (spacetimeRipples.length > 0) {
        drawSpacetimeRipples(ctx);
    }

    // Get audio data for visualization
    analyser.getByteFrequencyData(dataArray);
    updateBeatIntensity(dataArray);

    // Smooth star display mode transitions
    if (starDisplayTransition < starDisplayTransitionTarget) {
        starDisplayTransition = Math.min(1, starDisplayTransition + dt / 0.5); // 0.5s transition
    }

    blackHole.update(canvas, dataArray);
    timeline.update(getCurrentAudioTime(), dataArray);
    blackHole.draw(ctx);
    drawUserOrbits(ctx);
    timeline.draw(ctx, canvas.width, canvas.height, getCurrentAudioTime(), dataArray);

    // Lyrics float above black hole but under stars/particles
    if (musicStarted) {
        const currentAudioTime = getCurrentAudioTime();
        if (lyricPulseQueue.length > 0) {
            lyricPulseQueue = lyricPulseQueue.filter(pulse => {
                if (currentAudioTime >= pulse.time) {
                    blackHole.triggerPulse(pulse.intensity);
                    // Trigger star swaps for distance pulses
                    if (pulse.isDistancePulse && inDistanceMode) {
                        triggerStarSwaps();
                    }
                    return false;
                }
                return true;
            });
        }
        if (!isAltDimension && currentAudioTime >= altDimensionStartTime && (currentAudioTime < 70 || currentAudioTime >= 90)) {
            isAltDimension = true;
            altDimensionActivatedAt = currentAudioTime;
        }
        if (isAltDimension) {
            warpPhase += dt * 2.2;
            const elapsed = Math.max(0, currentAudioTime - (altDimensionActivatedAt || currentAudioTime));
            chaosProgress = Math.min(1, elapsed / 1.5);
        } else {
            chaosProgress = 0;
        }
        updateLyrics(currentAudioTime, dilatedDt);
        drawLyrics(ctx);

        // Draw distance mode star overlay
        if (distanceMode.active) {
            // Check if it's time to start fading out distance mode
            if (currentAudioTime >= distanceMode.endTime && !distanceMode.fadingOut) {
                distanceMode.fadingOut = true;
                distanceMode.fadeOutProgress = 0;
            }

            // Handle fade out
            if (distanceMode.fadingOut) {
                distanceMode.fadeOutProgress += dt / 1.5; // 1.5 second fade out
                if (distanceMode.fadeOutProgress >= 1) {
                    distanceMode.active = false;
                    distanceMode.fadingOut = false;
                    inDistanceMode = false;
                    console.log('Distance mode ended');
                }
            }

            if (distanceMode.active && distanceMode.part === 1) {
                drawDistanceModeStars(ctx, dt);
            }
        }

        // Update black hole opacity for fade out
        blackHole.updateOpacity(currentAudioTime);

        // Check if song has ended (3:25 = 205 seconds)
        if (currentAudioTime >= 201.3 && (stars.length > 0 || backgroundStars.length > 0 || blackHole.fieldLines.length > 0)) {
            stars = [];
            backgroundStars = [];
            blackHole.fieldLines = [];
            particles = []; // Also clear any remaining particles
        }

        // Display ending image after 2:34
        if (currentAudioTime >= 154 && endingImage.complete) {
            ctx.save();

            const targetSize = 600;
            const imgW = endingImage.naturalWidth;
            const imgH = endingImage.naturalHeight;
            const scale = Math.min(targetSize / imgW, targetSize / imgH);
            const drawW = imgW * scale;
            const drawH = imgH * scale;
            const drawX = (canvas.width - drawW) / 2;
            const drawY = (canvas.height - drawH) / 2;

            ctx.drawImage(endingImage, drawX, drawY, drawW, drawH);
            ctx.restore();
        }
    }

    updateOrbitPulseWaves(dt);

    stars.forEach(star => {
        if (isAltDimension && chaosProgress > 0) {
            if (star.slingshotTimer <= 0 && Math.random() < 0.002 * chaosProgress) {
                star.slingshotTimer = 0.3 + Math.random() * 0.4;
                star.slingshotBoost = 1.6 + Math.random() * 1.4;
            }
        }
        if (star.slingshotTimer > 0) {
            star.slingshotTimer -= dt;
            if (star.slingshotTimer <= 0) {
                star.slingshotBoost = 1;
            }
        }
        star.update(canvas);

        // Skip drawing stars in the center area during distance mode part 1 to avoid duplicates
        if (distanceMode.active && distanceMode.part === 1) {
            const centerX = canvas.width / 2;
            const centerY = canvas.height / 2;
            const distFromCenter = Math.hypot(star.x - centerX, star.y - centerY);
            if (distFromCenter < 250) {
                return; // Skip drawing this star
            }
        }

        star.draw(ctx);
    });

    constellationHover.draw(ctx);
    // Update and draw background stars
    backgroundStars.forEach(star => {
        star.update(canvas);
        star.draw(ctx);
    });

    // Update and draw constellation lines
    constellationLines = constellationLines.filter(line => {
        line.update(dt);
        line.draw(ctx);
        return !line.isDead();
    });

    particles = particles.filter(particle => {
        particle.update();
        particle.draw(ctx);
        return !particle.isDead();
    });

    drips = drips.filter(drip => {
    drip.age += dt;

    if (!drip.splattered) {
        // Apply gravity
        drip.vy += drip.gravity * dt;

        // Store trail position every few frames
        if (drip.trail.length === 0 || Math.hypot(drip.x - drip.trail[drip.trail.length - 1].x, drip.y - drip.trail[drip.trail.length - 1].y) > 6) {
            drip.trail.push({ x: drip.x, y: drip.y });
            if (drip.trail.length > 18) drip.trail.shift();
        }

        drip.x += drip.vx * dt;
        drip.y += drip.vy * dt;

        // Slow horizontal drag
        drip.vx *= 0.98;

        // Splatter when it falls far enough from origin or hits canvas edge
        const distFromOrigin = Math.hypot(drip.x - blackHole.x, drip.y - blackHole.y);
        if (distFromOrigin > 180 + Math.random() * 60 || drip.y > canvas.height * 0.85) {
            drip.splattered = true;
            drip.splatX = drip.x;
            drip.splatY = drip.y;
            drip.splatAge = 0;
        }
    } else {
        drip.splatAge += dt;
    }

    const isDead = drip.splattered
        ? drip.splatAge >= drip.splatLife
        : drip.age >= drip.life;

    if (isDead) return false;

    // Determine color — red in altDimension, cool blue otherwise
    const r = 200;
const g = 20;
const b = 30;
    const colorStr = `${r}, ${g}, ${b}`;

    ctx.save();

    if (!drip.splattered) {
        // Draw liquid trail
        if (drip.trail.length > 1) {
            ctx.beginPath();
            ctx.moveTo(drip.trail[0].x, drip.trail[0].y);
            for (let k = 1; k < drip.trail.length; k++) {
                const p = k / drip.trail.length;
                ctx.lineWidth = drip.size * p * 0.9;
                ctx.strokeStyle = `rgba(${colorStr}, ${0.5 * p})`;
                ctx.lineTo(drip.trail[k].x, drip.trail[k].y);
            }
            ctx.stroke();
        }

        // Draw drip head — teardrop shape
        const lifeT = drip.age / drip.life;
        const alpha = Math.max(0, 1 - lifeT * 0.4);
        ctx.fillStyle = `rgba(${colorStr}, ${alpha})`;
        ctx.shadowBlur = 12;
        ctx.shadowColor = `rgba(${colorStr}, 0.6)`;

        // Elongate in direction of travel
        const speed = Math.hypot(drip.vx, drip.vy);
        const elongation = Math.min(2.2, 1 + speed / 140);
        const travelAngle = Math.atan2(drip.vy, drip.vx);

        ctx.translate(drip.x, drip.y);
        ctx.rotate(travelAngle - Math.PI / 2);
        ctx.scale(1, elongation);
        ctx.beginPath();
        ctx.arc(0, 0, drip.size, 0, Math.PI * 2);
        ctx.fill();
    } else {
        // Draw splatter
        const splatT = drip.splatAge / drip.splatLife;
        const splatAlpha = Math.max(0, 1 - splatT);
        const splatScale = easeOutCubic(splatT);

        ctx.globalAlpha = splatAlpha;
        ctx.fillStyle = `rgba(${colorStr}, 0.8)`;
        ctx.shadowBlur = 8;
        ctx.shadowColor = `rgba(${colorStr}, 0.5)`;

        // Central splat blob
        ctx.beginPath();
        ctx.arc(drip.splatX, drip.splatY, drip.splatRadius * splatScale, 0, Math.PI * 2);
        ctx.fill();

        // 4-6 small splatter rays
        const rayCount = 5;
        for (let r = 0; r < rayCount; r++) {
            const rayAngle = (Math.PI * 2 * r / rayCount) + splatT * 0.5;
            const rayLen = drip.splatRadius * 1.8 * splatScale;
            const rx = drip.splatX + Math.cos(rayAngle) * rayLen;
            const ry = drip.splatY + Math.sin(rayAngle) * rayLen;
            ctx.beginPath();
            ctx.arc(rx, ry, drip.size * 0.5 * (1 - splatT), 0, Math.PI * 2);
            ctx.fill();
        }
    }

    ctx.restore();
    return true;
});

    // Update and draw question mark burst
    questionMarks = questionMarks.filter(mark => {
        mark.age += dt;
        const lifeT = mark.age / mark.life;
        if (lifeT >= 1) {
            return false;
        }
        mark.x += mark.vx * dt;
        mark.y += mark.vy * dt;
        mark.vx *= 0.96;
        mark.vy *= 0.96;
        const alpha = Math.max(0, 1 - lifeT);
        const distorted = getDistortedPosition(mark.x, mark.y, blackHole);
        ctx.save();
        ctx.globalAlpha = alpha * 0.9;
        ctx.translate(distorted.x, distorted.y);
        ctx.rotate(mark.rotation);
        ctx.fillStyle = 'rgb(180, 253, 255)';
        ctx.shadowBlur = 10;
        ctx.shadowColor = 'rgba(34, 165, 252, 0.8)';
        ctx.font = `700 ${mark.size}px 'Segoe UI', sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('?', 0, 0);
        ctx.restore();
        return true;
    });

    // Update and draw puzzle bursts
    puzzleBursts = puzzleBursts.filter(burst => {
    burst.age += dt;
    const lifeT = burst.age / burst.life;
    if (lifeT >= 1) return false;

    // Lock bursts stay centered and pulse; puzzle bursts fly outward
    if (!burst.isLock) {
        burst.x += burst.vx * dt;
        burst.y += burst.vy * dt;
        burst.vx *= 0.97;
        burst.vy *= 0.97;
    }

    burst.rotation += burst.spin * dt;
    const alpha = lifeT < 0.1
        ? lifeT / 0.1                          // quick fade in
        : Math.max(0, 1 - (lifeT - 0.6) / 0.4); // hold then fade out

    const image = burst.isLock ? lockImage : puzzleImage;
    if (!image.complete) return true;

    const scale = burst.isLock
        ? burst.scale * (1 + Math.sin(lifeT * Math.PI) * 0.15) // gentle pulse
        : burst.scale * (1 + lifeT * 0.5);

    const drawW = image.naturalWidth * scale;
    const drawH = image.naturalHeight * scale;
    const distorted = burst.isLock
        ? { x: blackHole.x, y: blackHole.y }
        : getDistortedPosition(burst.x, burst.y, blackHole);

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(distorted.x, distorted.y);
    ctx.rotate(burst.rotation);
    ctx.drawImage(image, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
    return true;
});
    checkCollisions();

    // Draw mirror effect (post-process, mirrors right half to left)
    if (mirrorMode.active) {
        drawMirrorEffect(ctx, dt);
    }

    // Draw nightshot overlay on top of everything
    if (nightshotMode.active) {
        drawNightshotOverlay(ctx, dt);
    }

    ctx.restore();

    requestAnimationFrame(animate);
}

requestAnimationFrame(animate);